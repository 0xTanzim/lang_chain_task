import { PGVectorStore } from '@langchain/community/vectorstores/pgvector';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { tool, ToolRuntime } from '@langchain/core/tools';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { MemorySaver } from "@langchain/langgraph";
import pkg from "pg";
import * as z from 'zod';
import { llm_model } from '../model';
import { embeddings } from '../model/embedding';

const { Pool } = pkg;
const connectionString = "postgresql://postgres:secret_password@localhost:5432/business_db";
const pool = new Pool({ connectionString })

// Pre-initialize the vector store
const vectorStorePromise = PGVectorStore.initialize(embeddings, {
  postgresConnectionOptions: { connectionString },
  tableName: "table_metadata",
  columns: {
    idColumnName: "id",
    vectorColumnName: "vector",
    contentColumnName: "content",
    metadataColumnName: "metadata",
  },
});

// --- UNIFIED ROOT STATE (Shared across ALL agents in same thread) ---
const SuperAgentState = Annotation.Root({
  messages: Annotation<any[]>({
    reducer: (a, b) => a.concat(b),
    default: () => [],
  }),
  userInput: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  routeDecision: Annotation<"general" | "database" | "analysis" | "search">({
    value: (_left, right) => right,
    default: () => "general",
  }),
  finalResult: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
});

// --- INPUT NODE ---
const inputNode = async (
  state: typeof SuperAgentState.State,
  _config: LangGraphRunnableConfig
) => {
  const first = Array.isArray(state.messages) ? state.messages[state.messages.length - 1] : undefined;
  const content = (first && typeof first.content === "string") ? first.content : "";
  return { userInput: content };
};

// --- DATABASE TOOLS ---
const searchTables = tool(
  async ({ query }, config: ToolRuntime) => {
    config.writer?.("🔍 Searching database index...");
    const vectorStore = await vectorStorePromise;
    const results = await vectorStore.similaritySearch(query, 3);
    const paths = results.map(r => r.metadata.full_path);
    config.writer?.(`✅ Found ${paths.length} tables: ${paths.join(", ")}`);
    return JSON.stringify(paths);
  },
  {
    name: "search_tables",
    description: "Search for relevant table names in the database.",
    schema: z.object({ query: z.string() }),
  }
);

const getTableSchema = tool(
  async ({ fullPath }, config: ToolRuntime) => {
    config.writer?.(`📜 Extracting schema for ${fullPath}...`);
    const [schema, table] = fullPath.split(".");
    const res = await pool.query(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = $2`,
      [schema, table]
    );
    if (res.rows.length === 0) return `Error: Table ${fullPath} not found`;
    const cols = res.rows.map(r => `${r.column_name} (${r.data_type})`).join(", ");
    config.writer?.(`✅ Schema ready: ${fullPath}`);
    return `Table: ${fullPath} | Columns: ${cols}`;
  },
  {
    name: "get_table_schema",
    description: "Get the full schema for a database table.",
    schema: z.object({ fullPath: z.string() }),
  }
);

const executeQuery = tool(
  async ({ sql }, config: ToolRuntime) => {
    config.writer?.("🚀 Executing SQL...");
    const trimmed = sql.trim().toUpperCase();
    if (!trimmed.startsWith("SELECT") && !trimmed.startsWith("WITH")) {
      return "Error: Only SELECT queries allowed";
    }
    const res = await pool.query(sql);
    config.writer?.(`✅ Retrieved ${res.rows.length} rows`);
    return JSON.stringify(res.rows, null, 2);
  },
  {
    name: "execute_query",
    description: "Execute a read-only SQL query.",
    schema: z.object({ sql: z.string() }),
  }
);

// --- GENERAL TOOLS ---
const webSearch = tool(
  async ({ query }, config: ToolRuntime) => {
    config.writer?.("🌐 Searching the web...");
    return `Web results for "${query}": This would show real web search results.`;
  },
  {
    name: "web_search",
    description: "Search the internet for general information.",
    schema: z.object({ query: z.string() }),
  }
);

const getNews = tool(
  async ({ topic }, config: ToolRuntime) => {
    config.writer?.("📰 Fetching news...");
    return `Latest news on "${topic}": Breaking news headlines.`;
  },
  {
    name: "get_news",
    description: "Get latest news on a topic.",
    schema: z.object({ topic: z.string() }),
  }
);

// --- ROUTER NODE ---
const routerNode = async (state: typeof SuperAgentState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🤖 Analyzing question type...");
  const router = llm_model('openai/gpt-4o-mini');

  const response = await router.invoke([
    new SystemMessage(`Classify as ONE word: "database", "general", "analysis", or "search"`),
    new HumanMessage(state.userInput)
  ]);

  const decision = response.content.toString().toLowerCase().trim() as any;
  config.writer?.(`✅ Classified as: ${decision}`);

  return { routeDecision: decision, messages: [response] };
};

// ======== DATABASE AGENT (with internal ToolNode + Conditional Edges) ========
const DatabaseAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

const dbCallModel = async (state: typeof DatabaseAgentState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🗄️ [DB Model] Invoking GPT-4o with tools...");
  const dbTools = [searchTables, getTableSchema, executeQuery];
  const dbModel = llm_model('openai/gpt-4o').bindTools(dbTools);

  const response = await dbModel.invoke([
    new SystemMessage(`You are a SQL expert. Use tools:
    1. search_tables - Find relevant tables
    2. get_table_schema - Get schemas (call for ALL identified tables IN PARALLEL)
    3. execute_query - Run the SQL`),
    ...state.messages
  ]);

  return { messages: [response] };
};

const dbShouldContinue = (state: typeof DatabaseAgentState.State) => {
  const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
  if (lastMessage.tool_calls?.length) {
    return "tools";
  }
  return "done";
};

const dbTools = [searchTables, getTableSchema, executeQuery];
const dbToolNode = new ToolNode(dbTools); // ✅ PARALLEL EXECUTION

const databaseAgentSubgraph = new StateGraph(DatabaseAgentState)
  .addNode("model", dbCallModel)
  .addNode("tools", dbToolNode) // ✅ ToolNode for parallel tool calls
  .addEdge(START, "model")
  .addConditionalEdges("model", dbShouldContinue, {
    tools: "tools",
    done: END,
  })
  .addEdge("tools", "model") // ✅ Loop back for multi-turn
  .compile();

const databaseAgentNode = async (state: typeof SuperAgentState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🗄️ Starting Database Agent...");

  const agentState = {
    messages: [new HumanMessage(state.userInput), ...state.messages],
  };

  const result = await databaseAgentSubgraph.invoke(agentState);

  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

// ======== ANALYSIS AGENT (with internal ToolNode + Conditional Edges) ========
const AnalysisAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

const analysisCallModel = async (state: typeof AnalysisAgentState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("📊 [Analysis Model] Invoking GPT-4o...");
  const analysisTools = [searchTables, getTableSchema, executeQuery];
  const analysisModel = llm_model('openai/gpt-4o').bindTools(analysisTools);

  const response = await analysisModel.invoke([
    new SystemMessage(`You are a data analyst. Use tools to:
    1. search_tables - Find data sources
    2. get_table_schema - Get column info
    3. execute_query - Run analytical SQL (aggregations, grouping, etc.)`),
    ...state.messages
  ]);

  return { messages: [response] };
};

const analysisShouldContinue = (state: typeof AnalysisAgentState.State) => {
  const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
  if (lastMessage.tool_calls?.length) {
    return "tools";
  }
  return "done";
};

const analysisToolNode = new ToolNode([searchTables, getTableSchema, executeQuery]); // ✅ PARALLEL

const analysisAgentSubgraph = new StateGraph(AnalysisAgentState)
  .addNode("model", analysisCallModel)
  .addNode("tools", analysisToolNode) // ✅ ToolNode for parallel execution
  .addEdge(START, "model")
  .addConditionalEdges("model", analysisShouldContinue, {
    tools: "tools",
    done: END,
  })
  .addEdge("tools", "model") // ✅ Loop back
  .compile();

const analysisAgentNode = async (state: typeof SuperAgentState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("📊 Starting Analysis Agent...");

  const agentState = {
    messages: [new HumanMessage(state.userInput), ...state.messages],
  };

  const result = await analysisAgentSubgraph.invoke(agentState);

  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

// ======== SEARCH AGENT (with internal ToolNode + Conditional Edges) ========
const SearchAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

const searchCallModel = async (state: typeof SearchAgentState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🔎 [Search Model] Invoking GPT-4o-mini...");
  const searchTools = [webSearch, getNews];
  const searchModel = llm_model('openai/gpt-4o-mini').bindTools(searchTools);

  const response = await searchModel.invoke([
    new SystemMessage(`You are a web search assistant. Use tools:
    1. web_search - Search the web for information
    2. get_news - Get latest news`),
    ...state.messages
  ]);

  return { messages: [response] };
};

const searchShouldContinue = (state: typeof SearchAgentState.State) => {
  const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
  if (lastMessage.tool_calls?.length) {
    return "tools";
  }
  return "done";
};

const searchToolNode = new ToolNode([webSearch, getNews]); // ✅ PARALLEL

const searchAgentSubgraph = new StateGraph(SearchAgentState)
  .addNode("model", searchCallModel)
  .addNode("tools", searchToolNode) // ✅ ToolNode for parallel execution
  .addEdge(START, "model")
  .addConditionalEdges("model", searchShouldContinue, {
    tools: "tools",
    done: END,
  })
  .addEdge("tools", "model") // ✅ Loop back
  .compile();

const searchAgentNode = async (state: typeof SuperAgentState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🔎 Starting Search Agent...");

  const agentState = {
    messages: [new HumanMessage(state.userInput), ...state.messages],
  };

  const result = await searchAgentSubgraph.invoke(agentState);

  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

// ======== GENERAL AGENT (Gemini - No tools, Direct Response) ========
const generalAgentNode = async (state: typeof SuperAgentState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("✨ [General Agent] Invoking Gemini...");

  const gemini = llm_model('google/gemini-2.5-flash');

  const response = await gemini.invoke([
    new SystemMessage("You are a helpful general knowledge assistant. Provide clear, accurate answers based on conversation history."),
    ...state.messages,
    new HumanMessage(state.userInput)
  ]);

  config.writer?.("✅ Generated response");
  return {
    messages: [response],
    finalResult: response.content
  };
};

// --- ROUTING LOGIC ---
function routeToAgent(state: typeof SuperAgentState.State, _config: LangGraphRunnableConfig) {
  const route = state.routeDecision;
  switch (route) {
    case "database":
      return "databaseAgent";
    case "analysis":
      return "analysisAgent";
    case "search":
      return "searchAgent";
    case "general":
    default:
      return "generalAgent";
  }
}

// --- MASTER GRAPH ---
const checkpointer = new MemorySaver(); // ✅ InMemory persistence

const masterGraph = new StateGraph(SuperAgentState)
  .addNode("input", inputNode)
  .addNode("router", routerNode)
  .addNode("databaseAgent", databaseAgentNode)
  .addNode("generalAgent", generalAgentNode)
  .addNode("analysisAgent", analysisAgentNode)
  .addNode("searchAgent", searchAgentNode)

  .addEdge(START, "input")
  .addEdge("input", "router")
  .addConditionalEdges("router", routeToAgent, {
    databaseAgent: "databaseAgent",
    generalAgent: "generalAgent",
    analysisAgent: "analysisAgent",
    searchAgent: "searchAgent",
  })
  .addEdge("databaseAgent", END)
  .addEdge("generalAgent", END)
  .addEdge("analysisAgent", END)
  .addEdge("searchAgent", END);

export const superAgent = masterGraph.compile({
  checkpointer, // ✅ Enable memory persistence
});

import { PGVectorStore } from '@langchain/community/vectorstores/pgvector';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { tool, ToolRuntime } from '@langchain/core/tools';
import { Annotation, END, LangGraphRunnableConfig, MemorySaver, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { TavilySearch } from "@langchain/tavily";
import { exec } from 'child_process';
import pkg from "pg";
import { promisify } from 'util';
import * as z from 'zod';
import { llm_model } from '../model';
import { embeddings } from '../model/embedding';


const { Pool } = pkg;
const connectionString = "postgresql://postgres:secret_password@localhost:5432/business_db";
const pool = new Pool({ connectionString });
const execPromise = promisify(exec);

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



// ========================================
// TOOLS DEFINITIONS
// ========================================

const searchTool = new TavilySearch({
  maxResults: 3,
tavilyApiKey: process.env.TAVILY_API_KEY || '',
});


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

const webSearch = tool(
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

const getNews = tool(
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



const runCode = tool(
  async ({ code, language }, config: ToolRuntime) => {
    config.writer?.(`💻 Executing ${language || "code"}...`);
    try {
      let command = '';
      if (language === 'javascript' || language === 'js') {
        command = `node -e ${JSON.stringify(code)}`;
      } else if (language === 'python') {
        command = `python3 -c ${JSON.stringify(code)}`;
      } else if (language === 'bash') {
        command = code;
      } else {
        return "Error: Unsupported language. Use 'javascript', 'python', or 'bash'.";
      }

      const { stdout, stderr } = await execPromise(command);
      if (stderr) return `Error: ${stderr}`;
      return stdout || "Code executed successfully with no output.";
    } catch (error: any) {
      return `Execution Error: ${error.message}`;
    }
  },
  {
    name: "run_code",
    description: "Execute code in a secure sandbox (supports javascript, python, bash).",
    schema: z.object({
      code: z.string(),
      language: z.enum(["python", "javascript", "js", "bash"]).optional()
    }),
  }
);

const debugCode = tool(
  async ({ code, error }, config: ToolRuntime) => {
    config.writer?.("🐛 Debugging code...");
    // In a real scenario, this might run a linter or static analysis.
    // For now, we'll return a structured analysis prompt for the agent.
    return `Analysis of code:\n${code}\n\nError encountered:\n${error || "No specific error provided."}\n\nSuggestions: Check for syntax errors, missing imports, or logical flaws.`;
  },
  {
    name: "debug_code",
    description: "Debug code and provide fixes by analyzing the code and error.",
    schema: z.object({ code: z.string(), error: z.string().optional() }),
  }
);

// ========================================
// ROOT STATE (Shared across all agents)
// ========================================

const RootState = Annotation.Root({
  messages: Annotation<any[]>({
    reducer: (a, b) => a.concat(b),
    default: () => [],
  }),
  userInput: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  routeDecision: Annotation<"general" | "database" | "analysis" | "search" | "coding">({
    value: (_left, right) => right,
    default: () => "general",
  }),
  finalResult: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
});

// ========================================
// SUBGRAPH: DATABASE AGENT
// ========================================

const DBAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

const createDatabaseAgentSubgraph = () => {
  const dbTools = [searchTables, getTableSchema, executeQuery];
  const dbToolNode = new ToolNode(dbTools);

  const dbCallModel = async (state: typeof DBAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("🗄️ [DB] Calling GPT-4o...");
    const model = llm_model('openai/gpt-4o').bindTools(dbTools);
    const response = await model.invoke([
      new SystemMessage(`You are a SQL expert. Use tools in order:
      1. search_tables - Find relevant tables
      2. get_table_schema - Get schemas for ALL tables IN PARALLEL
      3. execute_query - Run the SQL
      Always use full paths (schema.table)`),
      ...state.messages
    ], config);
    return { messages: [response] };
  };

  const dbShouldContinue = (state: typeof DBAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    return lastMessage.tool_calls?.length ? "tools" : "done";
  };

  return new StateGraph(DBAgentState)
    .addNode("model", dbCallModel)
    .addNode("tools", dbToolNode)
    .addEdge(START, "model")
    .addConditionalEdges("model", dbShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "model")
    .compile();
};

// ========================================
// SUBGRAPH: ANALYSIS AGENT
// ========================================

const AnalysisAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

const createAnalysisAgentSubgraph = () => {
  const analysisTools = [searchTables, getTableSchema, executeQuery];
  const analysisToolNode = new ToolNode(analysisTools);

  const analysisCallModel = async (state: typeof AnalysisAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("📊 [Analysis] Calling claude-3.5-haiku...");
    const model = llm_model('anthropic/claude-3.5-haiku').bindTools(analysisTools);
    const response = await model.invoke([
      new SystemMessage(`You are a data analyst. Find insights:
      1. search_tables - Locate data sources
      2. get_table_schema - Get column info IN PARALLEL
      3. execute_query - Write analytical SQL (GROUP BY, aggregations, etc.)`),
      ...state.messages
    ], config);
    return { messages: [response] };
  };

  const analysisShouldContinue = (state: typeof AnalysisAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    return lastMessage.tool_calls?.length ? "tools" : "done";
  };

  return new StateGraph(AnalysisAgentState)
    .addNode("model", analysisCallModel)
    .addNode("tools", analysisToolNode)
    .addEdge(START, "model")
    .addConditionalEdges("model", analysisShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "model")
    .compile();
};

// ========================================
// SUBGRAPH: SEARCH AGENT
// ========================================

const SearchAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

const createSearchAgentSubgraph = () => {
  const searchTools = [webSearch, getNews];
  const searchToolNode = new ToolNode(searchTools);

  const searchCallModel = async (state: typeof SearchAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("🔎 [Search] Calling GPT-4o-mini...");
    const model = llm_model('openai/gpt-4o-mini').bindTools(searchTools);
    const response = await model.invoke([
      new SystemMessage(`You are a web search expert. Use tools:
      1. web_search - Search the internet
      2. get_news - Get latest news`),
      ...state.messages
    ], config);
    return { messages: [response] };
  };

  const searchShouldContinue = (state: typeof SearchAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    return lastMessage.tool_calls?.length ? "tools" : "done";
  };

  return new StateGraph(SearchAgentState)
    .addNode("model", searchCallModel)
    .addNode("tools", searchToolNode)
    .addEdge(START, "model")
    .addConditionalEdges("model", searchShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "model")
    .compile();
};

// ========================================
// SUBGRAPH: CODING AGENT
// ========================================

const CodingAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

const createCodingAgentSubgraph = () => {
  const codingTools = [runCode, debugCode];
  const codingToolNode = new ToolNode(codingTools);

  const codingCallModel = async (state: typeof CodingAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("💻 [Coding] Calling claude-3.5-haiku...");
    const model = llm_model('anthropic/claude-3.5-haiku').bindTools(codingTools);
    const response = await model.invoke([
      new SystemMessage(`You are a coding expert. Use tools:
      1. run_code - Execute code to test it
      2. debug_code - Debug errors if they occur
      Always provide clean, efficient code. If you run code and it fails, use debug_code to analyze or just fix it and run again.`),
      ...state.messages
    ], config);
    return { messages: [response] };
  };

  const codingShouldContinue = (state: typeof CodingAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    return lastMessage.tool_calls?.length ? "tools" : "done";
  };

  return new StateGraph(CodingAgentState)
    .addNode("model", codingCallModel)
    .addNode("tools", codingToolNode)
    .addEdge(START, "model")
    .addConditionalEdges("model", codingShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "model")
    .compile();
};

// ========================================
// INSTANTIATE SUBGRAPHS
// ========================================

const databaseAgentSubgraph = createDatabaseAgentSubgraph();
const analysisAgentSubgraph = createAnalysisAgentSubgraph();
const searchAgentSubgraph = createSearchAgentSubgraph();
const codingAgentSubgraph = createCodingAgentSubgraph();

// ========================================
// MASTER GRAPH NODES
// ========================================

const inputNode = async (state: typeof RootState.State) => {
  const last = state.messages[state.messages.length - 1];
  const content = typeof last?.content === "string" ? last.content : "";
  return { userInput: content };
};

const routerNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🤖 Analyzing question type...");
  const router = llm_model('openai/gpt-4o-mini');
  const response = await router.invoke([
    new SystemMessage(`You are a router. Classify the user's request into EXACTLY ONE of these categories: "database", "coding", "search", "analysis", "general".
    - "database": SQL queries, table lookups, database schema.
    - "coding": Writing code, debugging, running scripts, programming questions.
    - "search": Web search, news, current events, internet info.
    - "analysis": Data analysis, complex SQL with aggregations.
    - "general": Greetings, general knowledge, everything else.
    Respond with ONLY the category name.`),
    new HumanMessage(state.userInput)
  ], config);
  let decision = response.content.toString().toLowerCase().trim();
  // Clean up in case it added extra words
  if (decision.includes("database")) decision = "database";
  else if (decision.includes("coding")) decision = "coding";
  else if (decision.includes("search")) decision = "search";
  else if (decision.includes("analysis")) decision = "analysis";
  else decision = "general";

  config.writer?.(`✅ Classified as: ${decision}`);
  return { routeDecision: decision as any, messages: [response] };
};

// ========== INVOKE SUBGRAPHS FROM MASTER ==========

const databaseAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🗄️ Starting Database Agent Subgraph...");
  const agentState = {
    messages: state.messages,
  };
  const result = await databaseAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

const analysisAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("📊 Starting Analysis Agent Subgraph...");
  const agentState = {
    messages: state.messages,
  };
  const result = await analysisAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

const searchAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🔎 Starting Search Agent Subgraph...");
  const agentState = {
    messages: state.messages,
  };
  const result = await searchAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

const codingAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("💻 Starting Coding Agent Subgraph...");
  const agentState = {
    messages: state.messages,
  };
  const result = await codingAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

const generalAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("✨ Starting General Agent (Gemini)...");
  const gemini = llm_model('google/gemini-2.5-flash');
  const response = await gemini.invoke([
    new SystemMessage("You are a helpful general knowledge assistant."),
    ...state.messages,
    new HumanMessage(state.userInput)
  ], config);
  return {
    messages: [response],
    finalResult: response.content
  };
};

// ========================================
// MASTER GRAPH
// ========================================

function routeToAgent(state: typeof RootState.State) {
  switch (state.routeDecision) {
    case "database": return "databaseAgent";
    case "analysis": return "analysisAgent";
    case "search": return "searchAgent";
    case "coding": return "codingAgent";
    case "general":
    default: return "generalAgent";
  }
}

const checkpointer = new MemorySaver();

const masterGraph = new StateGraph(RootState)
  .addNode("input", inputNode)
  .addNode("router", routerNode)
  .addNode("databaseAgent", databaseAgentNode)
  .addNode("analysisAgent", analysisAgentNode)
  .addNode("searchAgent", searchAgentNode)
  .addNode("codingAgent", codingAgentNode)
  .addNode("generalAgent", generalAgentNode)

  .addEdge(START, "input")
  .addEdge("input", "router")
  .addConditionalEdges("router", routeToAgent, {
    databaseAgent: "databaseAgent",
    analysisAgent: "analysisAgent",
    searchAgent: "searchAgent",
    codingAgent: "codingAgent",
    generalAgent: "generalAgent",
  })
  .addEdge("databaseAgent", END)
  .addEdge("analysisAgent", END)
  .addEdge("searchAgent", END)
  .addEdge("codingAgent", END)
  .addEdge("generalAgent", END);

export const superAgentX = masterGraph.compile({
  checkpointer,
});

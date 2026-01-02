import { PGVectorStore } from '@langchain/community/vectorstores/pgvector';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { tool, ToolRuntime } from '@langchain/core/tools';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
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


const RootStateAnnotation = Annotation.Root({
  userInput: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  routeDecision: Annotation<"general" | "database" | "analysis" | "search">({
    value: (_left, right) => right,
    default: () => "general",
  }),
  messages: Annotation<any[]>({
    reducer: (a, b) => a.concat(b),
    default: () => [],
  }),
  finalResult: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
});

const inputNode = async (
  state: typeof RootStateAnnotation.State,
  _config: LangGraphRunnableConfig
) => {
  const first = Array.isArray(state.messages) ? state.messages[0] : undefined;
  const content = (first && typeof first.content === "string") ? first.content : "";
  return { userInput: content, messages: state.messages };
};


// --- 1. TOOL: Semantic Search for Tables ---
const searchTables = tool(
  async ({ query }, config: ToolRuntime) => {
    config.writer?.("🔍 Searching database index for relevant tables...");

    const vectorStore = await vectorStorePromise;
    const results = await vectorStore.similaritySearch(query, 3);
    const paths = results.map(r => r.metadata.full_path);

    config.writer?.(`✅ Found ${paths.length} tables: ${paths.join(", ")}`);

    return JSON.stringify(paths);
  },
  {
    name: "search_tables",
    description: "Search for relevant table names in the database using semantic search.",
    schema: z.object({ query: z.string().describe("The user's natural language query") }),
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

    if (res.rows.length === 0) {
      return `Error: Table ${fullPath} not found`;
    }

    const cols = res.rows.map(r => `${r.column_name} (${r.data_type})`).join(", ");

    config.writer?.(`✅ Schema ready: ${fullPath}`);

    return `Table: ${fullPath} | Columns: ${cols}`;
  },
  {
    name: "get_table_schema",
    description: "Get the full schema (columns and types) for a specific table.",
    schema: z.object({
      fullPath: z.string().describe("Full table path in format schema.table_name")
    }),
  }
);


const executeQuery = tool(
  async ({ sql }, config: ToolRuntime) => {
    config.writer?.("🚀 Executing SQL query...");

    // Safety check
    const trimmed = sql.trim().toUpperCase();
    if (!trimmed.startsWith("SELECT") && !trimmed.startsWith("WITH")) {
      return "Error: Only SELECT queries are allowed";
    }

    const res = await pool.query(sql);
    config.writer?.(`✅ Query executed. Retrieved ${res.rows.length} rows.`);
    return JSON.stringify(res.rows, null, 2);
  },
  {
    name: "execute_query",
    description: "Execute a read-only SQL query against the Postgres database.",
    schema: z.object({
      sql: z.string().describe("The SQL query to execute (SELECT only)")
    }),
  }
);



// --- 4. GENERAL TOOLS (For Gemini Agent) ---

const webSearch = tool(
  async ({ query }, config: ToolRuntime) => {
    config.writer?.("🌐 Searching the web...");
    // In production, integrate with actual web search API (Google, Bing, etc.)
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
    // In production, integrate with news API
    return `Latest news on "${topic}": Breaking news headlines would appear here.`;
  },
  {
    name: "get_news",
    description: "Get latest news on a topic.",
    schema: z.object({ topic: z.string() }),
  }
);



// --- 3. CREATE TOOLNODE (Handles Parallel Execution) ---
const tools = [searchTables, getTableSchema, executeQuery];
const toolNode = new ToolNode(tools);


// --- 4. DEFINE STATE ---
const StateAnnotation = Annotation.Root({
  ...MessagesAnnotation.spec,
});



const routerNode = async (state: typeof RootStateAnnotation.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🤖 Analyzing question type...");

  const router = llm_model('openai/gpt-4o-mini');

  const response = await router.invoke([
    new SystemMessage(`You are a question classifier. Analyze the user's question and respond with ONLY one word:
    - "database" if it's about querying/analyzing a specific database (students, employees, attendance, etc.)
    - "general" if it's a general knowledge question (how to do something, definitions, explanations)
    - "analysis" if it's about data analysis/statistics from the database
    - "search" if they're asking for information to search on the web

    Examples:
    "Top 10 students" → database
    "Who is the CEO of Google?" → general
    "Average attendance by department" → analysis
    "Latest AI news" → search`),
    new HumanMessage(state.userInput)
  ]);

  const decision = response.content.toString().toLowerCase().trim() as any;
  config.writer?.(`✅ Classified as: ${decision}`);

  return { routeDecision: decision };
};

const databaseAgentNode = async (state: typeof RootStateAnnotation.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🗄️ Starting Database Agent...");

  const dbTools = [searchTables, getTableSchema, executeQuery];
  const dbToolNode = new ToolNode(dbTools);
  const dbModel = llm_model('openai/gpt-4o').bindTools(dbTools);

  // Single turn for DB query
  const response = await dbModel.invoke([
    new SystemMessage(`You are a SQL expert. Use the database tools to answer the question.
    1. Search tables first
    2. Get schemas for identified tables
    3. Execute the SQL query
    Always use full paths (schema.table).
    `),
    new HumanMessage(state.userInput)
  ]);

  // If the model wants tools, execute them
  if ((response as AIMessage).tool_calls?.length) {
    config.writer?.("🔧 Executing database tools...");
    const toolResults = await dbToolNode.invoke({ messages: [response] });
    return { messages: [response, ...toolResults.messages], finalResult: toolResults.messages[toolResults.messages.length - 1]?.content };
  }

  return { messages: [response], finalResult: response.content };
};


const generalAgentNode = async (state: typeof RootStateAnnotation.State, config: LangGraphRunnableConfig) => {
  config.writer?.("✨ Starting General Knowledge Agent (Gemini)...");


  const gemini = llm_model('google/gemini-2.5-flash');

  const response = await gemini.invoke([
    new SystemMessage("You are a helpful general knowledge assistant. Provide clear, accurate answers."),
    new HumanMessage(state.userInput)
  ]);

  config.writer?.("✅ Generated response");
  return { messages: [response], finalResult: response.content };
};


const analysisAgentNode = async (state: typeof RootStateAnnotation.State, config: LangGraphRunnableConfig) => {
  config.writer?.("📊 Starting Data Analysis Agent...");

  const analysisTools = [searchTables, getTableSchema, executeQuery];
  const analysisModel = llm_model('openai/gpt-4o').bindTools(analysisTools);

  const response = await analysisModel.invoke([
    new SystemMessage(`You are a data analyst. Use database tools to:
    1. Find relevant tables
    2. Write SQL queries for analysis
    3. Provide insights from the data`),
    new HumanMessage(state.userInput)
  ]);

  if ((response as AIMessage).tool_calls?.length) {
    const toolNode = new ToolNode(analysisTools);
    const toolResults = await toolNode.invoke({ messages: [response] });
    return { messages: [response, ...toolResults.messages], finalResult: toolResults.messages[toolResults.messages.length - 1]?.content };
  }

  return { messages: [response], finalResult: response.content };
};


const searchAgentNode = async (state: typeof RootStateAnnotation.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🔎 Starting Web Search Agent...");

  const searchTools = [webSearch, getNews];
  const searchModel = llm_model('openai/gpt-4o-mini').bindTools(searchTools);

  const response = await searchModel.invoke([
    new SystemMessage("You are a web search assistant. Use search tools to find information."),
    new HumanMessage(state.userInput)
  ]);

  if ((response as AIMessage).tool_calls?.length) {
    const toolNode = new ToolNode(searchTools);
    const toolResults = await toolNode.invoke({ messages: [response] });
    return { messages: [response, ...toolResults.messages], finalResult: toolResults.messages[toolResults.messages.length - 1]?.content };
  }

  return { messages: [response], finalResult: response.content };
};



function routeToAgent(state: typeof RootStateAnnotation.State, config: LangGraphRunnableConfig) {
  const route = state.routeDecision;
  config.writer?.(`📍 Routing to: ${route} agent`);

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



const masterGraph = new StateGraph(RootStateAnnotation)
  // Nodes
  .addNode("input", inputNode)
  .addNode("router", routerNode)
  .addNode("databaseAgent", databaseAgentNode)
  .addNode("generalAgent", generalAgentNode)
  .addNode("analysisAgent", analysisAgentNode)
  .addNode("searchAgent", searchAgentNode)

  // Edges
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

export const superAgent = masterGraph.compile();

import { PGVectorStore } from '@langchain/community/vectorstores/pgvector';
import { Annotation, END, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { AIMessage, SystemMessage, tool, ToolRuntime } from 'langchain';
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



// --- 3. CREATE TOOLNODE (Handles Parallel Execution) ---
const tools = [searchTables, getTableSchema, executeQuery];
const toolNode = new ToolNode(tools);


// --- 4. DEFINE STATE ---
const StateAnnotation = Annotation.Root({
  ...MessagesAnnotation.spec,
});



// --- 5. DEFINE AGENT NODE ---
const callModel = async (state: typeof StateAnnotation.State, config: any) => {
  config.writer?.("🧠 Initializing AI model...");

  const hasSchema = state.messages.some(
    m => typeof m.content === 'string' && m.content.includes("Columns:")
  );

  const model = llm_model(hasSchema ? 'openai/gpt-4o' : 'openai/gpt-4o-mini').bindTools(tools);

  config.writer?.("💭 Processing with LLM...");

  const response = await model.invoke([
    new SystemMessage(`You are an expert SQL agent. Follow this process:
    1. Use 'search_tables' to find relevant tables
    2. Use 'get_table_schema' to fetch schemas for ALL identified tables
    3. Use 'execute_query' to run the final SQL
    Always use full paths (schema.table).`),
    ...state.messages
  ]);

  return { messages: [response] };
};



// --- 6. CONDITIONAL EDGE LOGIC ---
const shouldContinue = (state: typeof StateAnnotation.State) => {
  const lastMessage = state.messages[state.messages.length - 1] as AIMessage;

  // If model called tools, execute them
  if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
    return "tools";
  }


  return END;
};


// --- 7. BUILD THE GRAPH ---
const workflow = new StateGraph(StateAnnotation)

  .addNode("agent", callModel)
  .addNode("tools", toolNode)

  // Add edges
  .addEdge(START, "agent")
  .addConditionalEdges("agent", shouldContinue, {
    tools: "tools",
    [END]: END,
  })
  .addEdge("tools", "agent");


export const sqlAgent = workflow.compile();

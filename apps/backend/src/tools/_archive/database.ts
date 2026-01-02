import { PGVectorStore } from "@langchain/community/vectorstores/pgvector";
import { createAgent, createMiddleware, SystemMessage, tool, ToolRuntime } from "langchain";
import pkg from "pg";
import { z } from "zod";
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

     const writer = config.writer;

    writer?.("🔍 Identifying relevant tables across all schemas...");
    const vectorStore = await vectorStorePromise;

    const results = await vectorStore.similaritySearch(query, 5);
    // Return full_path (schema.table) so the agent knows exactly where they are
    return results.map(r => r.metadata.full_path);
  },
  {
    name: "search_tables",
    description: "Search for table names (e.g., hr.employees) relevant to the query.",
    schema: z.object({ query: z.string() }),
  }
);


// --- 2. TOOL: Parallel Schema Fetching ---
const getTableSchema = tool(
  async ({ fullPath }, config: ToolRuntime) => {
    config.writer?.(`📜 Fetching schema for ${fullPath}...`);

    const parts = fullPath.split(".");
    if (parts.length !== 2) return `Error: Invalid path format ${fullPath}. Use schema.table`;

    const [schema, table] = parts;
    const res = await pool.query(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = $2`,
      [schema, table]
    );

    if (res.rows.length === 0) return `Error: Table ${fullPath} not found.`;

    const columns = res.rows.map(r => `${r.column_name} (${r.data_type})`).join(", ");
    return `Table: ${fullPath} | Columns: ${columns}`;
  },
  {
    name: "get_table_schema",
    description: "Get column definitions for a specific table path (schema.table).",
    schema: z.object({ fullPath: z.string() }),
  }
);


const executeQuery = tool(
  async ({ sql }, config: ToolRuntime) => {
    config.writer?.("🚀 Executing SQL query...");

    // Safety check: Only allow SELECT queries
    const trimmedSql = sql.trim().toUpperCase();
    if (!trimmedSql.startsWith("SELECT") && !trimmedSql.startsWith("WITH")) {
      return "Error: Only read-only SELECT or WITH queries are allowed for safety.";
    }

    try {
      const res = await pool.query(sql);
      return JSON.stringify(res.rows);
    } catch (err: any) {
      return `SQL Error: ${err.message}. Please fix the query and try again.`;
    }
  },
  {
    name: "execute_query",
    description: "Execute a read-only Postgres query. Use full paths (schema.table). Only SELECT queries are allowed.",
    schema: z.object({ sql: z.string() }),
  }
);


// --- 4. Cost Optimization Middleware ---
const modelRouter = createMiddleware({
  name: "Model Router",
  wrapModelCall:  (request, callNext) => {
      const hasSchemaInfo = request.messages.some(m => typeof m.content === 'string' && m.content.includes("Columns:"));
      const model = hasSchemaInfo ? llm_model('openai/gpt-4o') : llm_model('openai/gpt-4o-mini');
      return callNext({ ...request, model });
  }
})


// --- 5. CREATE AGENT ---
export const sqlAgent = createAgent({
  model: llm_model('openai/gpt-4o-mini'),
  name: "SQLAgent",
  tools: [searchTables, getTableSchema, executeQuery],
  middleware: [modelRouter],
  systemPrompt: new SystemMessage(`You are an expert SQL agent that helps users query a Postgres database.
    Your goal is to provide accurate, data-driven answers to user questions.

    Follow these steps:
    1. **Search**: Use 'search_tables' to find relevant tables across all schemas (public, hr, sales).
    2. **Schema**: Use 'get_table_schema' to understand the columns and types for the identified tables.
    3. **Query**: Write and execute a read-only SQL query using 'execute_query'. Always use full table paths (e.g., 'hr.employees').
    4. **Analyze**: Review the results. If there's an error, fix the SQL and try again.
    5. **Final Answer**: Provide a clear, concise final answer based on the data retrieved.

    Important Rules:
    - Always use full table paths in the format 'schema.table'.
    - Only perform read-only queries (SELECT).
    - If you cannot find the data, explain why.
    - Show your reasoning before each step.`)
})

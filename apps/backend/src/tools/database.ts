import { PGVectorStore } from '@langchain/community/vectorstores/pgvector';
import { tool, ToolRuntime } from '@langchain/core/tools';
import pkg from "pg";
import * as z from 'zod';
import { embeddings } from '../model/embedding';

const { Pool } = pkg;
const connectionString = "postgresql://postgres:secret_password@localhost:5432/business_db";
const pool = new Pool({ connectionString });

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
// DATABASE TOOLS
// ========================================

export const searchTables = tool(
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

export const getTableSchema = tool(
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

export const executeQuery = tool(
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

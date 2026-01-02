import { PGVectorStore } from "@langchain/community/vectorstores/pgvector";
import 'dotenv/config';
import pkg from "pg";
import { embeddings } from "../src/model/embedding.ts";
const { Client } = pkg;

async function bootstrapIndex() {
  const connectionString = "postgresql://postgres:secret_password@localhost:5432/business_db";
  const client = new Client({ connectionString });
  await client.connect();
  console.log("✅ Connected to Postgres!");

  // 1. Fetch schema, table name, and column names
  const res = await client.query(`
    SELECT
      t.table_schema,
      t.table_name,
      string_agg(c.column_name, ', ') as columns,
      obj_description(pgc.oid, 'pg_class') as table_description
    FROM information_schema.tables t
      JOIN pg_class pgc ON t.table_name = pgc.relname
    JOIN information_schema.columns c
      ON t.table_schema = c.table_schema
      AND t.table_name = c.table_name
    WHERE t.table_schema NOT IN ('information_schema', 'pg_catalog')
    AND t.table_type = 'BASE TABLE'
    GROUP BY t.table_schema, t.table_name , pgc.oid
  `);

  const tables = res.rows; // Array of { table_schema, table_name, columns , table_description }

  // 2. Initialize the Vector Store
  const vectorStore = await PGVectorStore.initialize(embeddings, {
    postgresConnectionOptions: {
      connectionString: connectionString,
    },
    tableName: "table_metadata",
    columns: {
      idColumnName: "id",
      vectorColumnName: "vector",
      contentColumnName: "content",
      metadataColumnName: "metadata"
    },
  });

  // 3. Clear old metadata
  await client.query("TRUNCATE TABLE table_metadata");
  console.log("🧹 Index cleared for multi-schema sync.");

  // 4.  Include schema and columns in content and metadata
  const documents = tables.map((row) => ({
    pageContent: `Table: ${row.table_name} | Schema: ${row.table_schema} | Columns: ${row.columns} | Description: This table contains business data for ${row.table_name} in the ${row.table_schema} domain.`,
    metadata: {
      table_name: row.table_name,
      schema_name: row.table_schema,
      full_path: `${row.table_schema}.${row.table_name}`
    },
  }));

  await vectorStore.addDocuments(documents);
  console.log(`🚀 Vectorized ${tables.length} tables across all schemas!`);

  await client.end();
  console.log("👋 Connections closed. Exiting...");
  process.exit(0);
}

bootstrapIndex().catch(console.error);

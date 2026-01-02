import "dotenv/config";
import { indexPublicFolder } from '../rag';

async function main() {
  console.log("🚀 Starting ingestion of public folder...");

  // Check if DATABASE_URL is set
  if (!process.env.DATABASE_URL) {
    console.error("❌ DATABASE_URL is not set in .env file");
    console.error("Please add DATABASE_URL to your .env file.");
    process.exit(1);
  }

  try {
    await indexPublicFolder();
    console.log("✅ Ingestion complete!");
    console.log("👋 Exiting...\n");
    // Force exit to close all connections
    process.exit(0);
  } catch (error: any) {
    console.error("❌ Ingestion failed:", error?.message || error);
    if (error?.code === 'ECONNREFUSED') {
      console.error("\n💡 Hint: Make sure PostgreSQL is running on the configured host and port.");
    }
    process.exit(1);
  }
}

await main();

# Backend - SuperAgent X

A sophisticated multi-agent system built with LangGraph that specializes in routing user queries to the most appropriate agent: Database, Coding, Search, Analysis, RAG (Retrieval-Augmented Generation), or General Knowledge.

## 🚀 Features

- **Multi-Agent Architecture**: Router intelligently routes queries to specialized agents
- **Structured Output**: All agents return validated JSON responses using Zod schemas
- **LLM Support**: Works with OpenAI, Anthropic, and Gemini models via OpenRouter
- **RAG System**: Retrieve and index documents from PostgreSQL vector store
- **Database Tools**: Execute SQL queries, explore table schemas, and analyze data
- **Web Search**: Tavily integration for real-time web information
- **Code Generation**: Generate, run, and debug code
- **Streaming API**: HTTP server with streaming support for real-time responses

## 📋 Prerequisites

- Node.js 20+
- PostgreSQL 12+ with pgvector extension
- Environment variables configured in `.env`

## 🔧 Environment Setup

Create a `.env` file in the `apps/backend` directory:

```bash
# LLM API Keys
export OPENROUTER_API_KEY="your-openrouter-key"

# Database
export DATABASE_URL="postgresql://user:password@localhost:5432/business_db"

# Search API
export TAVILY_API_KEY="your-tavily-key"

# LangSmith (Optional - for tracing)
export LANGSMITH_TRACING=true
export LANGSMITH_ENDPOINT=https://api.smith.langchain.com
export LANGSMITH_API_KEY=your-key
export LANGSMITH_PROJECT=agent-dev
```

## 📦 Installation

```bash
cd apps/backend
pnpm install
```

## 🎯 Quick Start

### Development Mode

```bash
# Run the agent in CLI mode
pnpm dev

# Run the HTTP server
pnpm dev:http

# Run the database server mode
pnpm dev:server
```

### Production

```bash
# Build the project
pnpm build

# Start the server
pnpm start:server
```

## 📚 Available Scripts

### Data Ingestion

```bash
# Index documents from public folder into vector store
pnpm ingest
```

This script:
- Loads PDFs and text files from `public/` directory
- Splits documents into 1000-character chunks
- Stores embeddings in PostgreSQL vector store
- Exits cleanly with exit code 0 on success

### Database Sync

```bash
# Sync database table metadata for vector search
pnpm sync-db
```

This script:
- Fetches all tables and columns from PostgreSQL
- Vectorizes table schema information
- Stores metadata in `table_metadata` vector store
- Helps the Database Agent find relevant tables
- Exits cleanly with exit code 0 on success

### Development

```bash
# Type checking
pnpm check-types

# Build
pnpm build

# Debug with inspector
pnpm debug
```

## 🏗️ Project Structure

```
src/
├── agent.ts                 # Main agent entry point
├── graph.ts                 # Master graph definition
├── server.ts                # HTTP server (Hono)
├── http.ts                  # HTTP client mode
├── constant/                # Constants and configuration
├── db/                      # Database utilities
├── model/                   # LLM model initialization
├── node/                    # Agent implementations
│   ├── router.ts           # Route decision agent
│   ├── database.ts         # Database specialist
│   ├── coding.ts           # Code generation specialist
│   ├── search.ts           # Web search specialist
│   ├── analysis.ts         # Data analysis specialist
│   ├── rag.ts              # Document retrieval specialist
│   ├── general.ts          # General knowledge agent
│   └── summarizer.ts       # Response aggregation
├── schema/                  # Zod schemas for validation
│   ├── state.ts            # Graph state definition
│   └── output.ts           # Response schema definitions
├── template/                # System prompts
├── tools/                   # Tool definitions
│   ├── database.ts         # SQL execution tools
│   ├── code.ts             # Code tools
│   ├── search.ts           # Search tools
│   ├── rag.ts              # Document retrieval tools
│   └── ...
├── rag/                     # Vector store and document loading
│   └── index.ts            # RAG utilities
└── scripts/                 # Standalone scripts
    ├── index-public.ts     # Document ingestion
    └── sync-db-metadata.ts # Database metadata sync
```

## 🤖 Agent Architecture

### Router Node
- Classifies user input into categories: database, coding, search, analysis, rag, general
- Routes to the most appropriate specialist agent

### Specialist Agents

#### Database Agent
- Searches for relevant tables via vector similarity
- Fetches table schemas
- Executes SQL queries
- Returns structured data with explanations

#### Coding Agent
- Generates code based on requirements
- Executes code safely
- Debugs code issues
- Returns code with verification results

#### Search Agent
- Performs web searches via Tavily
- Fetches recent news
- Aggregates and formats results
- Returns sources with snippets

#### Analysis Agent
- Analyzes data from databases
- Identifies trends and outliers
- Provides insights and summaries
- Returns analytical results

#### RAG Agent
- Retrieves relevant documents from knowledge base
- Falls back to web search if needed
- Returns answers with source metadata

#### General Agent
- Handles general knowledge questions
- Provides helpful information on various topics

### Summarizer Node
- Aggregates results from specialist agents
- Provides final formatted response

## 🔄 Structured Output

All agents return validated JSON responses:

```typescript
// Database Agent
{
  explanation: string,
  data: string,
  query: string
}

// Coding Agent
{
  explanation: string,
  code: string,
  language: string,
  verification: string
}

// Search Agent
{
  answer: string,
  sources: Array<{
    title: string,
    url: string,
    snippet: string
  }>
}

// Analysis Agent
{
  insights: string[],
  summary: string,
  data: string
}

// RAG Agent
{
  answer: string,
  metadata: Array<{
    source: string,
    page: number,
    content: string
  }>
}

// General Agent
{
  content: string
}
```

## 🛠️ Tools & Integrations

### Database Tools
- `search_tables` - Find tables by semantic similarity
- `get_table_schema` - Retrieve table structure
- `execute_query` - Run SQL queries safely

### Code Tools
- `generate_code` - Generate code snippets
- `run_code` - Execute code and capture output
- `debug_code` - Debug code issues

### Search Tools
- `web_search` - Search the web via Tavily
- `get_news` - Fetch recent news

### RAG Tools
- `retrieve_documents` - Query the knowledge base
- `web_search` - Fallback to web search

## 📡 API Endpoints

The HTTP server (Hono) provides:

- **Stream Endpoint**: `/api/stream` - Real-time streaming responses
- **Chat Endpoint**: `/api/chat` - Standard JSON responses
- **Health Check**: `/api/health` - Server status

## 🗄️ Database Setup

### Initialize PostgreSQL Vector Store

1. Install pgvector extension:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

2. Run ingestion scripts:
```bash
# Index documents
pnpm ingest

# Sync database metadata
pnpm sync-db
```

## 🐛 Troubleshooting

### DATABASE_URL not set
```bash
# Error: DATABASE_URL environment variable is not set
# Fix: Add DATABASE_URL to your .env file
```

### PostgreSQL Connection Failed
```bash
# Error: ECONNREFUSED
# Fix: Make sure PostgreSQL is running on the configured host and port
```

### Module Not Found
```bash
# Error: Cannot find module
# Fix: Ensure all dependencies are installed with pnpm install
```

### PDF Warnings
```
# Warning: Required "glyf" table is not found
# Note: These are harmless font warnings from PDF parsing, not errors
```

## 📝 Example Usage

### CLI Mode
```bash
pnpm dev "What are the top performing products this month?"
```

### HTTP Server
```bash
pnpm dev:http
# Then POST to http://localhost:3000/api/stream
```

## 🎓 Advanced Configuration

### Custom Models
Edit `src/model/index.ts` to add new model providers:

```typescript
export function llm_model(modelId: string) {
  // Add custom model initialization
}
```

### Custom Tools
Add new tools in `src/tools/`:
1. Define tool schema with Zod
2. Implement tool function
3. Export from `src/tools/index.ts`

### Custom Agents
Create new agent in `src/node/`:
1. Define agent subgraph with tool integration
2. Export node function
3. Add to master graph in `src/graph.ts`

## 🔍 Monitoring & Debugging

### LangSmith Integration
Enable tracing with LangSmith:
```bash
export LANGSMITH_TRACING=true
export LANGSMITH_API_KEY=your-key
pnpm dev
```

### Debug Mode
```bash
pnpm debug
# Runs with Node inspector for step-by-step debugging
```

## 📄 License

MIT

## 🤝 Contributing

1. Create a new branch for your feature
2. Make your changes
3. Test thoroughly
4. Submit a pull request

## 📞 Support

For issues and questions, please refer to the LangGraph documentation:
- [LangGraph Docs](https://langchain-ai.github.io/langgraph/)
- [LangChain Docs](https://python.langchain.com/)

# LangGraph TypeScript - Multi-Agent AI System

A production-ready TypeScript implementation of a sophisticated multi-agent AI system powered by LangGraph. This system intelligently routes queries to specialized agents for databases, code generation, web search, data analysis, and document retrieval.

## 🎯 Overview

This monorepo contains a complete AI-powered agent system with:

- **Multi-Agent Architecture**: Intelligent router that dispatches tasks to specialized agents
- **Type-Safe**: Full TypeScript support with Zod schema validation
- **Structured Output**: All agents return validated JSON responses
- **Multiple LLM Support**: Works with OpenAI, Anthropic, and Gemini via OpenRouter
- **Vector Search**: PostgreSQL + pgvector integration for semantic search
- **Web Integration**: Real-time search and news via Tavily
- **HTTP API**: Streaming responses with Hono web framework
- **Production Ready**: Error handling, logging, and monitoring

## 📁 Project Structure

```
.
├── apps/
│   ├── backend/              # Main agent system
│   │   ├── src/
│   │   │   ├── agent.ts      # Agent entry point
│   │   │   ├── graph.ts      # Master graph definition
│   │   │   ├── node/         # Agent implementations
│   │   │   ├── tools/        # Tool definitions
│   │   │   ├── schema/       # Zod schemas
│   │   │   ├── template/     # System prompts
│   │   │   └── scripts/      # Data ingestion scripts
│   │   └── public/           # Documents for ingestion
│   └── frontend/             # Frontend application (optional)
├── packages/                 # Shared packages
├── sql/                      # Database initialization scripts
├── docker-compose.yml        # Docker configuration
└── pnpm-workspace.yaml       # Workspace configuration
```

## 🚀 Quick Start

### 1. Prerequisites

- **Node.js**: 20+ (with npm/pnpm)
- **PostgreSQL**: 12+ with pgvector extension
- **API Keys**: OpenRouter, Tavily (optional for search)

### 2. Environment Setup

Create `.env` file in `apps/backend`:

```bash
# LLM API
export OPENROUTER_API_KEY="sk-or-v1-..."

# Database
export DATABASE_URL="postgresql://user:password@localhost:5432/business_db"

# Search (optional)
export TAVILY_API_KEY="tvly-..."

# Monitoring (optional)
export LANGSMITH_TRACING=true
export LANGSMITH_API_KEY="lsv2_..."
export LANGSMITH_PROJECT="agent-dev"
```

### 3. Installation

```bash
# Install dependencies
pnpm install

# Navigate to backend
cd apps/backend

# Build TypeScript
pnpm build
```

### 4. Database Setup

```bash
# Start PostgreSQL (if using Docker)
docker-compose up -d postgres

# Initialize vector store
pnpm ingest

# Sync database metadata
pnpm sync-db
```

### 5. Run the Agent

```bash
# CLI mode
pnpm dev "What are my top customers?"

# HTTP server mode
pnpm dev:http
# Runs on http://localhost:3000
```

## 🤖 Agent System Architecture

### Query Flow

```
User Input
    ↓
Router Agent (Classifies query)
    ↓
    ├─→ Database Agent (SQL queries)
    ├─→ Coding Agent (Code generation)
    ├─→ Search Agent (Web search)
    ├─→ Analysis Agent (Data analysis)
    ├─→ RAG Agent (Document retrieval)
    └─→ General Agent (Knowledge)
    ↓
Summarizer (Aggregates results)
    ↓
Structured JSON Response
```

### Agents

| Agent | Purpose | Output |
|-------|---------|--------|
| **Router** | Classify and route queries | Category decision |
| **Database** | Execute SQL and analyze data | Query results + explanation |
| **Coding** | Generate and debug code | Code + verification |
| **Search** | Web search and news | Results with sources |
| **Analysis** | Data insights and trends | Insights + summary |
| **RAG** | Document retrieval | Answers with source metadata |
| **General** | General knowledge | Direct answer |
| **Summarizer** | Aggregate results | Final response |

## 🛠️ Commands

### Backend

```bash
cd apps/backend

# Development
pnpm dev              # Run CLI agent
pnpm dev:http        # Run HTTP server
pnpm dev:server      # Run database server mode

# Data Management
pnpm ingest          # Index documents from public/
pnpm sync-db         # Sync database table metadata

# Build & Quality
pnpm build           # Compile TypeScript
pnpm check-types     # Type checking
pnpm debug           # Debug with inspector

# Monitoring
pnpm dev:cli         # LangGraph CLI mode
```

## 📊 Data Files

Place documents in `apps/backend/public/` for ingestion:

- **PDFs**: `*.pdf` files are automatically indexed
- **Text**: `*.txt` files are indexed as-is
- **Limit**: Process large files separately to avoid memory issues

Example:
```bash
# Add documents
cp my-document.pdf apps/backend/public/

# Index them
pnpm ingest
```

## 🗄️ Database Schema

### Documents Table
```sql
CREATE TABLE documents (
  id UUID PRIMARY KEY,
  content TEXT,
  vector VECTOR(1536),
  metadata JSONB
);
```

### Table Metadata Table
```sql
CREATE TABLE table_metadata (
  id UUID PRIMARY KEY,
  content TEXT,
  vector VECTOR(1536),
  metadata JSONB  -- {table_name, schema_name, full_path}
);
```

## 🔌 API Endpoints

### HTTP Server (default: http://localhost:3000)

**Stream Endpoint** (Real-time responses)
```bash
curl -X POST http://localhost:3000/api/stream \
  -H "Content-Type: application/json" \
  -d '{"message": "What are the top products?"}'
```

**Chat Endpoint** (JSON response)
```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What are the top products?"}'
```

**Health Check**
```bash
curl http://localhost:3000/api/health
```

## 📖 Schema Examples

### Database Agent Response
```typescript
{
  explanation: "Retrieved top 10 products by revenue",
  data: "[{id: 1, name: 'Product A', revenue: 50000}, ...]",
  query: "SELECT * FROM products ORDER BY revenue DESC LIMIT 10"
}
```

### Coding Agent Response
```typescript
{
  explanation: "Created a function to calculate total revenue",
  code: "function calculateRevenue(sales) { ... }",
  language: "javascript",
  verification: "Executed successfully. Output: 150000"
}
```

### Search Agent Response
```typescript
{
  answer: "Current AI trends include...",
  sources: [
    {
      title: "AI Trends 2024",
      url: "https://example.com/ai-trends",
      snippet: "The latest in artificial intelligence..."
    }
  ]
}
```

## 🔐 Security

- **Input Validation**: All inputs validated with Zod
- **Structured Output**: LLM forced to return JSON via `withStructuredOutput`
- **Tool Isolation**: Tools run in controlled environments
- **Error Handling**: Comprehensive try-catch with fallbacks
- **No Secrets in Logs**: API keys excluded from debugging output

## 🐛 Troubleshooting

### PostgreSQL Connection Error
```
Error: ECONNREFUSED
→ Ensure PostgreSQL is running and DATABASE_URL is correct
```

### Module Not Found
```
Error: Cannot find module
→ Run pnpm install in the backend directory
```

### Vector Store Error
```
Error: pgvector extension not found
→ Create extension: CREATE EXTENSION vector;
```

### Ingestion Hangs
```
The script exits but takes time
→ This is normal; database connections are closing gracefully
→ Script exits with code 0 when complete
```

## 🎓 Learning Resources

- **LangGraph**: https://langchain-ai.github.io/langgraph/
- **LangChain JS**: https://js.langchain.com/
- **Hono Framework**: https://hono.dev/
- **Zod Validation**: https://zod.dev/

## 🔧 Configuration

### LLM Models

Edit `apps/backend/src/model/index.ts`:

```typescript
export function llm_model(modelId: string) {
  // openai/gpt-4o
  // openai/gpt-4o-mini
  // anthropic/claude-3.5-haiku
  // google/gemini-2.0-flash
}
```

### Custom Tools

1. Create `src/tools/my-tool.ts`:
```typescript
import { tool } from "@langchain/core/tools";
import { z } from "zod";

export const myTool = tool(
  async (input) => { /* implementation */ },
  {
    name: "my_tool",
    description: "What it does",
    schema: z.object({ /* input schema */ })
  }
);
```

2. Add to agent node and export

## 🤝 Contributing

1. Create feature branch: `git checkout -b feature/my-feature`
2. Make changes and test
3. Commit with clear messages
4. Push and create pull request

## 📄 License

MIT

## 📞 Support

- Check the backend README for detailed documentation
- Review error messages and hints provided by scripts
- Check `.env` configuration for missing keys
- Enable LangSmith tracing for detailed debugging

## 🎉 Features Showcase

### What You Can Do

```bash
# Ask about your database
"What are the top 10 customers by total spend?"

# Generate code
"Write a function to calculate compound interest"

# Search the web
"What are the latest AI developments?"

# Analyze data
"Find trends in sales data over the past quarter"

# Document retrieval
"What does our company policy say about remote work?"

# General knowledge
"Explain machine learning to a beginner"
```

Each query is intelligently routed to the best agent and returns structured, validated JSON responses.

---

**Built with ❤️ using LangGraph, TypeScript, and PostgreSQL**

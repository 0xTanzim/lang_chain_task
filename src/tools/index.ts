import { HumanMessage } from '@langchain/core/messages';
import { AgentState } from '../schema';
import { Command } from '@langchain/langgraph';

interface ToolDef {
  id: string;
  description: string;
  definition: any;
}

// Mock tool vector store (use Pinecone/Weaviate in production)
class ToolVectorStore {
  private tools: ToolDef[] = [
    {
      id: 'search_web',
      description: 'Search the internet for information',
      definition: {},
    },
    {
      id: 'query_database',
      description: 'Query the database for records',
      definition: {},
    },
    {
      id: 'analyze_code',
      description: 'Analyze and review TypeScript code',
      definition: {},
    },
  ];

  async similaritySearch(query: string, k: number): Promise<ToolDef[]> {
    // In production, use embedding-based similarity
    // For now, return first k tools
    return this.tools.slice(0, k);
  }
}

export const toolVectorStore = new ToolVectorStore();

export async function selectToolsNode(state: typeof AgentState.State) {
  const query = state.messages[state.messages.length - 1].content as string;

  // Semantic search for top 5 tools
  const topTools = await toolVectorStore.similaritySearch(query, 5);
  const toolIds = topTools.map((t) => t.id);

  // Route to expert based on intent
  const nextExpert: { [key: string]: string } = {
    GENERAL: 'gemini_expert',
    CODING: 'claude_expert',
    DATABASE: 'openai_expert',
  };

  return new Command({
    update: { selectedTools: toolIds },
    goto: nextExpert[state.intent],
  });
}

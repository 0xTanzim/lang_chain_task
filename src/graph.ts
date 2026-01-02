import { END, MemorySaver, START, StateGraph } from '@langchain/langgraph';
import { routerNode } from './llm';
import {
  aggregateResultsNode,
  fetchDatabaseNode,
  fetchWebNode,
  parallelFetchNode,
} from './llm/execution';
import {
  claudeExpertNode,
  geminiExpertNode,
  openaiExpertNode,
} from './model/model_route';
import { adaptiveRetrievalNode } from './rag';
import { AgentState } from './schema';
import { selectToolsNode } from './tools';

const builder = new StateGraph(AgentState)
  // Add all nodes
  .addNode('router', routerNode)
  .addNode('tool_selector', selectToolsNode)
  .addNode('adaptive_rag', adaptiveRetrievalNode)
  .addNode('gemini_expert', geminiExpertNode)
  .addNode('claude_expert', claudeExpertNode)
  .addNode('openai_expert', openaiExpertNode)
  .addNode('parallel_fetch', parallelFetchNode)
  .addNode('fetch_database', fetchDatabaseNode)
  .addNode('fetch_web', fetchWebNode)
  .addNode('aggregate', aggregateResultsNode)

  // Entry point
  .addEdge(START, 'router')

  // Main flow: router -> tool_selector -> RAG -> expert -> parallel -> aggregate
  .addEdge('router', 'tool_selector')
  .addEdge('tool_selector', 'adaptive_rag')
  .addConditionalEdges('adaptive_rag', (state) => {
    if (state.intent === 'CODING') return 'claude_expert';
    if (state.intent === 'DATABASE') return 'openai_expert';
    return 'gemini_expert';
  })
  .addEdge('claude_expert', 'parallel_fetch')
  .addEdge('openai_expert', 'parallel_fetch')
  .addEdge('gemini_expert', 'parallel_fetch')
  .addEdge('parallel_fetch', 'aggregate')
  .addEdge('aggregate', END);

// Compile with memory checkpointing
const checkpointer = new MemorySaver();
export const compiledGraph = builder.compile({ checkpointer });


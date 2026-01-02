import { Command, Send } from '@langchain/langgraph';
import { AgentState } from '../schema';

export interface ParallelResult {
  type: 'database' | 'web';
  result: string;
}

export function parallelFetchNode(state: typeof AgentState.State) {
  const query = state.messages[state.messages.length - 1].content as string;

  // Fan out to two nodes - they execute in parallel
  return new Command({
    goto: [
      new Send('fetch_database', { query }),
      new Send('fetch_web', { query }),
    ],
  });
}

export async function fetchDatabaseNode(state: { query: string }) {
  // Simulated database query
  const query = state.query;
  const dbResults = `Database results for: ${query}`;

  return {
    messages: [
      {
        role: 'assistant',
        content: dbResults,
      } as any,
    ],
  };
}

export async function fetchWebNode(state: { query: string }) {
  // Simulated web search
  const query = state.query;
  const webResults = `Web search results for: ${query}`;

  return {
    messages: [
      {
        role: 'assistant',
        content: webResults,
      } as any,
    ],
  };
}

export async function aggregateResultsNode(state: typeof AgentState.State) {
  // Combine parallel results
  const combined = state.messages
    .slice(-2)
    .map((m) => m.content)
    .join('\n---\n');

  return {
    messages: [
      {
        role: 'assistant',
        content: `Combined results:\n${combined}`,
      } as any,
    ],
  };
}

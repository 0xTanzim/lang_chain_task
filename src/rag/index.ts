import { model } from '../model';
import { AgentState } from '../schema';

interface Document {
  content: string;
  metadata?: any;
}

class RAGStore {
  async similaritySearch(query: string, k: number): Promise<Document[]> {
    return [];
  }
}

const ragStore = new RAGStore();
const llm = model('openai/gpt-4o');

export async function adaptiveRetrievalNode(state: typeof AgentState.State) {
  const query = state.messages[state.messages.length - 1].content as string;

  // Check if query complexity warrants retrieval
  const complexityCheck = await llm.invoke([
    {
      role: 'user',
      content: `Is this query complex enough to need document retrieval?
      "${query}"

      Answer yes/no:`,
    },
  ]);

  if (complexityCheck.content.toString().toLowerCase().includes('no')) {
    return { ragContext: [] }; // Skip retrieval
  }

  // Retrieve documents
  let docs = await ragStore.similaritySearch(query, 5);

  // Grade relevance
  const gradePrompt = `Grade these documents for relevance to: "${query}"

  Documents:
  ${docs.map((d) => d.content).join('\n---\n')}

  Return ONLY JSON: {"average_relevance": 0.0-1.0}. No other text.`;

  const gradeResponse = await llm.invoke([
    { role: 'user', content: gradePrompt },
  ]);

  const content = gradeResponse.content as string;
  // Try to find JSON block in markdown or just the first { last }
  const jsonMatch =
    content.match(/```json\s*([\s\S]*?)\s*```/) || content.match(/\{[\s\S]*\}/);
  const cleanJson = jsonMatch ? jsonMatch[1] || jsonMatch[0] : content;
  const grade = JSON.parse(cleanJson);
  const relevance = grade.average_relevance;

  // If relevance is low, rewrite query and retry
  if (relevance < 0.6) {
    const rewriteResponse = await llm.invoke([
      {
        role: 'user',
        content: `Rewrite this query for better clarity: "${query}"`,
      },
    ]);
    docs = await ragStore.similaritySearch(
      rewriteResponse.content as string,
      5
    );
  }

  return { ragContext: docs.map((d) => d.content) };
}

import { HumanMessage } from 'langchain';
import { compiledGraph } from './graph';

async function streamAgentResponse(userInput: string, threadId: string) {
  const config = { configurable: { thread_id: threadId } };

  // Stream with "updates" mode to show state changes
  const stream = await compiledGraph.stream(
    {
      messages: [new HumanMessage(userInput)],
    },
    { ...config, streamMode: 'updates' }
  );

  for await (const event of stream) {
    console.log('Update:', event);
  }
}

// Example usage
const result = await streamAgentResponse(
  'What are the top selling products?',
  'user-123'
);

console.log('Final Result:', result);

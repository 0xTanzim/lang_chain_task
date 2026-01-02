import { AgentState } from '../schema';
import { model } from './base';

const claudeModel = model('anthropic/claude-3.5-haiku');
const gptModel = model('openai/gpt-4o');
const geminiModel = model('google/gemini-2.5-flash');

export async function claudeExpertNode(state: typeof AgentState.State) {
  const toolsContext = `Available tools: ${state.selectedTools.join(', ')}`;
  const ragContext =
    state.ragContext.length > 0
      ? `\n\nRetrieved context:\n${state.ragContext.join('\n')}`
      : '';

  const response = await claudeModel.invoke([
    {
      role: 'user',
      content: `You are a coding expert. Solve this problem using the provided tools.

${toolsContext}
${ragContext}

User query: ${state.messages[state.messages.length - 1].content}`,
    },
  ]);

  return {
    messages: [response],
  };
}

export async function openaiExpertNode(state: typeof AgentState.State) {
  // GPT-4o for database & SQL tasks
  const toolsContext = `Available tools: ${state.selectedTools.join(', ')}`;

  const response = await gptModel.invoke([
    {
      role: 'user',
      content: `You are a database expert. Generate precise SQL and queries.

${toolsContext}

User query: ${state.messages[state.messages.length - 1].content}`,
    },
  ]);

  return {
    messages: [response],
  };
}

export async function geminiExpertNode(state: typeof AgentState.State) {
  // Gemini for fast, general inquiries
  const response = await geminiModel.invoke(state.messages);

  return {
    messages: [response],
  };
}

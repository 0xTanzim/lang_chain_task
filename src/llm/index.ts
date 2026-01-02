import { Command } from '@langchain/langgraph';
import { model } from '../model';
import { AgentState } from '../schema';

const classifier = model('openai/gpt-4o-mini');

interface IntentResult {
  intent: 'GENERAL' | 'CODING' | 'DATABASE';
}

export async function routerNode(state: typeof AgentState.State) {
  const userQuery = state.messages[state.messages.length - 1].content;

  const response = await classifier.invoke([
    {
      role: 'user',
      content: `Classify this query as GENERAL, CODING, or DATABASE:
      "${userQuery}"

      Return ONLY JSON: {"intent": "GENERAL"|"CODING"|"DATABASE"}. No other text.`,
    },
  ]);

  const content = response.content as string;
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  const cleanJson = jsonMatch ? jsonMatch[0] : content;
  const parsed = JSON.parse(cleanJson) as IntentResult;

  // Use Command for dynamic routing (update state + goto next node)
  return new Command({
    update: { intent: parsed.intent },
    goto: 'tool_selector', // Route to next node dynamically
  });
}

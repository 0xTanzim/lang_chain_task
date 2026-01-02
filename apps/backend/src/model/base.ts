import { ChatOpenAI } from '@langchain/openai';
import 'dotenv/config';

const apiKey = process.env.OPENROUTER_API_KEY;

if (!apiKey) {
  throw new Error('Missing OpenRouter API key');
}

const models = [
  'openai/gpt-4o-mini',
  'openai/gpt-4o',
  'google/gemini-2.5-flash',
  'anthropic/claude-3.5-haiku',
] as const;

type ModelName = (typeof models)[number];

export const llm_model = (modelName?: ModelName, options?: { maxTokens?: number }) => {
  return new ChatOpenAI({
    model: modelName || 'openai/gpt-4o-mini',
    verbose: true,
    temperature: 0,
    maxTokens: options?.maxTokens || 1000,
    configuration: {
      apiKey: apiKey,
      baseURL: 'https://openrouter.ai/api/v1',
      defaultHeaders: {
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'LangGraph TS App',
      },
    },
    timeout: 10000,
  });
};

import { InMemoryCache } from "@langchain/core/caches";
import { ChatOpenAI } from '@langchain/openai';
import 'dotenv/config';

const apiKey = process.env.OPENROUTER_API_KEY;

if (!apiKey) {
  throw new Error('Missing OpenRouter API key');
}

const cache = new InMemoryCache();

export const AVAILABLE_MODELS = [
  { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini', provider: 'OpenAI', description: 'Fast and efficient for simple tasks.' },
  { id: 'openai/gpt-4o', name: 'GPT-4o', provider: 'OpenAI', description: 'Most powerful model for complex reasoning.' },
  { id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash', provider: 'Google', description: 'High speed and large context window.' },
  { id: 'anthropic/claude-3.5-haiku', name: 'Claude 3.5 Haiku', provider: 'Anthropic', description: 'Excellent for coding and concise responses.' },
] as const;

export type ModelName = (typeof AVAILABLE_MODELS)[number]['id'];

export const llm_model = (modelName?: ModelName, options?: { maxTokens?: number }) => {
  return new ChatOpenAI({
    model: modelName || 'openai/gpt-4o-mini',
    temperature: 0,
    cache,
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

import 'dotenv/config';
import { OpenAIEmbeddings } from "@langchain/openai";

const apiKey = process.env.OPENROUTER_API_KEY;

if (!apiKey) {
  throw new Error('Missing OpenRouter API key');
}

export const embeddings = new OpenAIEmbeddings({
  apiKey: apiKey,
  model: "openai/text-embedding-3-small",
  configuration: {
    baseURL: "https://openrouter.ai/api/v1",
  },
});

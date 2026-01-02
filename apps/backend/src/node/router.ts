import { LangGraphRunnableConfig } from "@langchain/langgraph";
import { llm_model } from '../model';
import { RootState } from '../schema/state';
import { ROUTER_TEMPLATE } from '../template';

export const routerNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🤖 Analyzing question type...");
  const router = llm_model('openai/gpt-4o-mini');
  const prompt = await ROUTER_TEMPLATE.formatMessages({
    userInput: state.userInput,
  });
  const response = await router.invoke(prompt, config);
  let decision = response.content.toString().toLowerCase().trim();
  // Clean up in case it added extra words
  if (decision.includes("database")) decision = "database";
  else if (decision.includes("coding")) decision = "coding";
  else if (decision.includes("search")) decision = "search";
  else if (decision.includes("analysis")) decision = "analysis";
  else decision = "general";

  config.writer?.(`✅ Classified as: ${decision}`);
  return { routeDecision: decision as any };
};

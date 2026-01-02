import { LangGraphRunnableConfig } from "@langchain/langgraph";
import { llm_model } from '../model';
import { RouterResponseSchema } from "../schema/output";
import { RootState } from '../schema/state';
import { ROUTER_TEMPLATE } from '../template';

export const routerNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🤖 Analyzing question type...");

  const router = llm_model('openai/gpt-4o-mini').withStructuredOutput(RouterResponseSchema);

  const prompt = await ROUTER_TEMPLATE.formatMessages({
    userInput: state.userInput,
  });

  const response = await router.invoke(prompt, config);
  let decision = response.route;
  const reasoning = response.reasoning;
  const confidence = response.confidence;
  const dataScope = response.data_scope;

  config.writer?.(`🤔 Reasoning: ${reasoning}`);
  config.writer?.(`📊 Confidence: ${(confidence * 100).toFixed(1)}% | Scope: ${dataScope}`);

  // Handle low confidence: If the AI is unsure, default to 'general' to ask for clarification
  if (confidence < 0.6) {
    config.writer?.("⚠️ Low confidence detected. Routing to general for clarification.");
    decision = "general";
  }

  config.writer?.(`✅ Classified as: ${decision}`);

  return {
    routeDecision: decision,
    confidence: confidence,
    dataScope: dataScope
  };
};

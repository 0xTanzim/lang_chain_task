import { LangGraphRunnableConfig } from "@langchain/langgraph";
import { llm_model } from '../model';
import { RootState } from '../schema/state';
import { GENERAL_AGENT_TEMPLATE } from '../template';

export const generalAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("✨ Starting General Agent (Gemini)...");
  const gemini = llm_model('google/gemini-2.5-flash');
  const prompt = await GENERAL_AGENT_TEMPLATE.formatMessages({
    messages: state.messages,
    userInput: state.userInput,
  });
  const response = await gemini.invoke(prompt, config);
  return {
    messages: [response],
    finalResult: response.content
  };
};

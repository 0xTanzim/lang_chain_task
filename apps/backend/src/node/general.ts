import { SystemMessage } from "@langchain/core/messages";
import { LangGraphRunnableConfig } from "@langchain/langgraph";
import { llm_model } from '../model';
import { RootState } from '../schema/state';
import { GENERAL_AGENT_TEMPLATE } from '../template';

export const generalAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("✨ Starting General Agent (Gemini)...");

  let messages = state.messages;
  if (state.summary) {
    messages = [new SystemMessage(`Summary of previous conversation: ${state.summary}`), ...messages];
  }

  const gemini = llm_model('google/gemini-2.5-flash');
  const prompt = await GENERAL_AGENT_TEMPLATE.formatMessages({
    messages: messages,
    userInput: state.userInput,
  });
  const response = await gemini.invoke(prompt, config);
  return {
    messages: [response],
    finalResult: response.content
  };
};

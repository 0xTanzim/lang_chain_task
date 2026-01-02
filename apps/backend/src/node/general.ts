import { AIMessage, SystemMessage } from "@langchain/core/messages";
import { LangGraphRunnableConfig } from "@langchain/langgraph";
import { llm_model } from '../model';
import { GeneralResponseSchema } from '../schema/output';
import { RootState } from '../schema/state';
import { GENERAL_AGENT_TEMPLATE } from '../template';

export const generalAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("✨ Starting General Agent (Gemini)...");

  let messages = state.messages;
  if (state.summary) {
    messages = [new SystemMessage(`Summary of previous conversation: ${state.summary}`), ...messages];
  }

  const gemini = llm_model('google/gemini-2.5-flash').withStructuredOutput(GeneralResponseSchema);
  const prompt = await GENERAL_AGENT_TEMPLATE.formatMessages({
    messages: messages,
    userInput: state.userInput,
  });

  try {
    const response = await gemini.invoke(prompt, config);
    return {
      messages: [new AIMessage({ content: JSON.stringify(response) })],
      finalResult: JSON.stringify(response)
    };
  } catch (error: any) {
    console.error("Error in generalAgentNode:", error);
    // Fallback to non-structured output if structured fails
    const plainGemini = llm_model('google/gemini-2.5-flash');
    const response = await plainGemini.invoke(prompt, config);
    const fallback = { content: response.content.toString() };
    return {
      messages: [new AIMessage({ content: JSON.stringify(fallback) })],
      finalResult: JSON.stringify(fallback)
    };
  }
};

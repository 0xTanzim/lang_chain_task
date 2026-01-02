import { HumanMessage, RemoveMessage } from "@langchain/core/messages";
import { LangGraphRunnableConfig } from "@langchain/langgraph";
import { llm_model } from "../model";
import { RootState } from "../schema/state";

export const summarizerNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  const { messages, summary } = state;

  // Only summarize if there are more than 6 messages
  if (messages.length <= 6) {
    return {};
  }

  config.writer?.("📝 Summarizing conversation history...");

  const model = llm_model("openai/gpt-4o-mini");

  let summaryPrompt = "";
  if (summary) {
    summaryPrompt = `This is a summary of the conversation so far: ${summary}\n\nExtend the summary by taking into account the new messages above:`;
  } else {
    summaryPrompt = "Create a summary of the conversation above:";
  }

  const response = await model.invoke([
    ...messages,
    new HumanMessage(summaryPrompt),
  ]);

  // Keep only the last 2 messages and the new summary
  const deleteMessages = messages.slice(0, -2).map((m) => new RemoveMessage({ id: m.id }));

  return {
    summary: response.content,
    messages: deleteMessages,
  };
};

import { AIMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
import { SearchResponseSchema } from '../schema/output';
import { RootState } from '../schema/state';
import { SEARCH_AGENT_TEMPLATE } from '../template';
import { getNews, webSearch } from '../tools/search';

const SearchAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

export const createSearchAgentSubgraph = () => {
  const searchTools = [webSearch, getNews];
  const searchToolNode = new ToolNode(searchTools);

  const searchCallModel = async (state: typeof SearchAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("🔎 [Search] Calling GPT-4o-mini...");
    const model = llm_model('openai/gpt-4o-mini').bindTools(searchTools);
    const prompt = await SEARCH_AGENT_TEMPLATE.formatMessages({
      messages: state.messages,
    });
    const response = await model.invoke(prompt, config);
    return { messages: [response] };
  };

  const searchFinalize = async (state: typeof SearchAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("📝 [Search] Formatting final response...");
    try {
      const model = llm_model('openai/gpt-4o-mini').withStructuredOutput(SearchResponseSchema);

      const finalMessages = [
        ...state.messages,
        new SystemMessage("Based on the search results and the conversation history, provide the final response in the required structured format.")
      ];

      const response = await model.invoke(finalMessages, config);
      return { messages: [new AIMessage({ content: JSON.stringify(response) })] };
    } catch (error: any) {
      console.error("Error in searchFinalize:", error);
      const lastMessage = state.messages[state.messages.length - 1];
      return {
        messages: [new AIMessage({
          content: JSON.stringify({
            answer: lastMessage.content.toString(),
            sources: []
          })
        })]
      };
    }
  };

  const searchShouldContinue = (state: typeof SearchAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    if (lastMessage.tool_calls?.length) return "tools";
    return "finalize";
  };

  return new StateGraph(SearchAgentState)
    .addNode("model", searchCallModel)
    .addNode("tools", searchToolNode)
    .addNode("finalize", searchFinalize)
    .addEdge(START, "model")
    .addConditionalEdges("model", searchShouldContinue, { tools: "tools", finalize: "finalize" })
    .addEdge("tools", "model")
    .addEdge("finalize", END)
    .compile();
};

const searchAgentSubgraph = createSearchAgentSubgraph();

export const searchAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🔎 Starting Search Agent Subgraph...");

  let messages = state.messages;
  if (state.summary) {
    messages = [new SystemMessage(`Summary of previous conversation: ${state.summary}`), ...messages];
  }

  const agentState = {
    messages: messages,
  };
  const result = await searchAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

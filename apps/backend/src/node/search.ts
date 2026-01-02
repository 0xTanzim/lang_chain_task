import { AIMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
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

  const searchShouldContinue = (state: typeof SearchAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    return lastMessage.tool_calls?.length ? "tools" : "done";
  };

  return new StateGraph(SearchAgentState)
    .addNode("model", searchCallModel)
    .addNode("tools", searchToolNode)
    .addEdge(START, "model")
    .addConditionalEdges("model", searchShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "model")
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

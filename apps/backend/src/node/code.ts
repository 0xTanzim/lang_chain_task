import { AIMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
import { RootState } from '../schema/state';
import { CODING_AGENT_TEMPLATE } from '../template';
import { debugCode, runCode } from '../tools/code';

const CodingAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

export const createCodingAgentSubgraph = () => {
  const codingTools = [runCode, debugCode];
  const codingToolNode = new ToolNode(codingTools);

  const codingCallModel = async (state: typeof CodingAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("💻 [Coding] Calling claude-3.5-haiku...");
    const model = llm_model('anthropic/claude-3.5-haiku').bindTools(codingTools);
    const prompt = await CODING_AGENT_TEMPLATE.formatMessages({
      messages: state.messages,
    });
    const response = await model.invoke(prompt, config);
    return { messages: [response] };
  };

  const codingShouldContinue = (state: typeof CodingAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    return lastMessage.tool_calls?.length ? "tools" : "done";
  };

  return new StateGraph(CodingAgentState)
    .addNode("model", codingCallModel)
    .addNode("tools", codingToolNode)
    .addEdge(START, "model")
    .addConditionalEdges("model", codingShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "model")
    .compile();
};

const codingAgentSubgraph = createCodingAgentSubgraph();

export const codingAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("💻 Starting Coding Agent Subgraph...");

  let messages = state.messages;
  if (state.summary) {
    messages = [new SystemMessage(`Summary of previous conversation: ${state.summary}`), ...messages];
  }

  const agentState = {
    messages: messages,
  };
  const result = await codingAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

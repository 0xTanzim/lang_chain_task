import { AIMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
import { RootState } from '../schema/state';
import { ANALYSIS_AGENT_TEMPLATE } from '../template';
import { executeQuery, getTableSchema, searchTables } from '../tools/database';

const AnalysisAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

export const createAnalysisAgentSubgraph = () => {
  const analysisTools = [searchTables, getTableSchema, executeQuery];
  const analysisToolNode = new ToolNode(analysisTools);

  const analysisCallModel = async (state: typeof AnalysisAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("📊 [Analysis] Calling claude-3.5-haiku...");
    const model = llm_model('anthropic/claude-3.5-haiku').bindTools(analysisTools);
    const prompt = await ANALYSIS_AGENT_TEMPLATE.formatMessages({
      messages: state.messages,
    });
    const response = await model.invoke(prompt, config);
    return { messages: [response] };
  };

  const analysisShouldContinue = (state: typeof AnalysisAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    return lastMessage.tool_calls?.length ? "tools" : "done";
  };

  return new StateGraph(AnalysisAgentState)
    .addNode("model", analysisCallModel)
    .addNode("tools", analysisToolNode)
    .addEdge(START, "model")
    .addConditionalEdges("model", analysisShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "model")
    .compile();
};

const analysisAgentSubgraph = createAnalysisAgentSubgraph();

export const analysisAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("📊 Starting Analysis Agent Subgraph...");

  let messages = state.messages;
  if (state.summary) {
    messages = [new SystemMessage(`Summary of previous conversation: ${state.summary}`), ...messages];
  }

  const agentState = {
    messages: messages,
  };
  const result = await analysisAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

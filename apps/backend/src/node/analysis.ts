import { AIMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
import { AnalysisResponseSchema } from '../schema/output';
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

  const analysisFinalize = async (state: typeof AnalysisAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("📝 [Analysis] Formatting final response...");
    try {
      const model = llm_model('anthropic/claude-3.5-haiku').withStructuredOutput(AnalysisResponseSchema);

      // Add a final instruction to ensure the model generates the structured output
      const finalMessages = [
        ...state.messages,
        new SystemMessage("Based on the data retrieved and the conversation history, provide the final analysis in the required structured format.")
      ];

      const response = await model.invoke(finalMessages, config);
      return { messages: [new AIMessage({ content: JSON.stringify(response) })] };
    } catch (error: any) {
      console.error("Error in analysisFinalize:", error);
      const lastMessage = state.messages[state.messages.length - 1];
      return {
        messages: [new AIMessage({
          content: JSON.stringify({
            insights: [],
            summary: lastMessage.content.toString(),
            data: ""
          })
        })]
      };
    }
  };

  const analysisShouldContinue = (state: typeof AnalysisAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    if (lastMessage.tool_calls?.length) return "tools";
    return "finalize";
  };

  return new StateGraph(AnalysisAgentState)
    .addNode("model", analysisCallModel)
    .addNode("tools", analysisToolNode)
    .addNode("finalize", analysisFinalize)
    .addEdge(START, "model")
    .addConditionalEdges("model", analysisShouldContinue, { tools: "tools", finalize: "finalize" })
    .addEdge("tools", "model")
    .addEdge("finalize", END)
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

  // Invoke the Analysis subgraph
  const result = await analysisAgentSubgraph.invoke(agentState, config);

  // The last message in the subgraph is the structured AnalysisResponse
  const lastMessage = result.messages[result.messages.length - 1];

  return {
    // We return all messages; the messagesStateReducer will merge them correctly
    messages: result.messages,
    finalResult: lastMessage?.content || ""
  };
};

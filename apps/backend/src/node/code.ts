import { AIMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
import { CodingResponseSchema } from '../schema/output';
import { RootState } from '../schema/state';
import { CODING_AGENT_TEMPLATE } from '../template';
import { debugCode, generateCode, runCode } from '../tools/code';

const CodingAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

export const createCodingAgentSubgraph = () => {
  const codingTools = [runCode, debugCode, generateCode];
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

  const codingFinalize = async (state: typeof CodingAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("📝 [Coding] Formatting final response...");
    try {
      const model = llm_model('anthropic/claude-3.5-haiku').withStructuredOutput(CodingResponseSchema);

      const finalMessages = [
        ...state.messages,
        new SystemMessage("Based on the code generation/execution results and the conversation history, provide the final response in the required structured format.")
      ];

      const response = await model.invoke(finalMessages, config);
      return { messages: [new AIMessage({ content: JSON.stringify(response) })] };
    } catch (error: any) {
      console.error("Error in codingFinalize:", error);
      const lastMessage = state.messages[state.messages.length - 1];
      return {
        messages: [new AIMessage({
          content: JSON.stringify({
            explanation: lastMessage.content.toString(),
            code: "",
            language: "unknown",
            verification: "Not verified"
          })
        })]
      };
    }
  };

  const codingShouldContinue = (state: typeof CodingAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    if (lastMessage.tool_calls?.length) return "tools";
    return "finalize";
  };

  return new StateGraph(CodingAgentState)
    .addNode("model", codingCallModel)
    .addNode("tools", codingToolNode)
    .addNode("finalize", codingFinalize)
    .addEdge(START, "model")
    .addConditionalEdges("model", codingShouldContinue, { tools: "tools", finalize: "finalize" })
    .addEdge("tools", "model")
    .addEdge("finalize", END)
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

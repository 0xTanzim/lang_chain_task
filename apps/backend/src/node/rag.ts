import { AIMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
import { RAGResponseSchema } from '../schema/output';
import { RootState } from '../schema/state';
import { RAG_AGENT_TEMPLATE } from '../template';
import { retrieveDocuments } from '../tools/rag';
import { webSearch } from '../tools/search';

const RAGAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
});

export const createRAGAgentSubgraph = () => {
  const ragTools = [retrieveDocuments, webSearch];
  const ragToolNode = new ToolNode(ragTools);

  const ragCallModel = async (state: typeof RAGAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("🤖 [RAG] Consulting knowledge base...");
    const model = llm_model('openai/gpt-4o').bindTools(ragTools);
    const prompt = await RAG_AGENT_TEMPLATE.formatMessages({
      messages: state.messages,
    });
    const response = await model.invoke(prompt, config);
    return { messages: [response] };
  };

  const ragFinalize = async (state: typeof RAGAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("📝 [RAG] Formatting final response...");
    try {
      const model = llm_model('openai/gpt-4o').withStructuredOutput(RAGResponseSchema);

      const finalMessages = [
        ...state.messages,
        new SystemMessage("Based on the retrieved documents and the conversation history, provide the final response in the required structured format.")
      ];

      const response = await model.invoke(finalMessages, config);
      return { messages: [new AIMessage({ content: JSON.stringify(response) })] };
    } catch (error: any) {
      console.error("Error in ragFinalize:", error);
      const lastMessage = state.messages[state.messages.length - 1];
      return {
        messages: [new AIMessage({
          content: JSON.stringify({
            answer: lastMessage.content.toString(),
            metadata: []
          })
        })]
      };
    }
  };

  const ragShouldContinue = (state: typeof RAGAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    if (lastMessage.tool_calls?.length) return "tools";
    return "finalize";
  };

  return new StateGraph(RAGAgentState)
    .addNode("model", ragCallModel)
    .addNode("tools", ragToolNode)
    .addNode("finalize", ragFinalize)
    .addEdge(START, "model")
    .addConditionalEdges("model", ragShouldContinue, { tools: "tools", finalize: "finalize" })
    .addEdge("tools", "model")
    .addEdge("finalize", END)
    .compile();
};

const ragAgentSubgraph = createRAGAgentSubgraph();

export const ragAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("📚 Starting RAG Agent Subgraph...");

  let messages = state.messages;
  if (state.summary) {
    messages = [new SystemMessage(`Summary of previous conversation: ${state.summary}`), ...messages];
  }

  const agentState = {
    messages: messages,
  };

  // Invoke the RAG subgraph
  const result = await ragAgentSubgraph.invoke(agentState, config);

  // The last message in the subgraph is the structured RAGResponse
  const lastMessage = result.messages[result.messages.length - 1];

  return {
    // We return all messages; the messagesStateReducer will merge them correctly
    messages: result.messages,
    finalResult: lastMessage?.content || ""
  };
};

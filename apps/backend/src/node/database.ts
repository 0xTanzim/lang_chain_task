import { AIMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
import { RootState } from '../schema/state';
import { DATABASE_AGENT_TEMPLATE } from '../template';
import { executeQuery, getTableSchema, searchTables } from '../tools/database';

const DBAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
  retryCount: Annotation<number>({
    reducer: (x, y) => x + y,
    default: () => 0,
  }),
});

export const createDatabaseAgentSubgraph = () => {
  const dbTools = [searchTables, getTableSchema, executeQuery];
  const dbToolNode = new ToolNode(dbTools);

  const dbCallModel = async (state: typeof DBAgentState.State, config: LangGraphRunnableConfig) => {
    config.writer?.("🗄️ [DB] Calling GPT-4o...");
    const model = llm_model('openai/gpt-4o').bindTools(dbTools);
    const prompt = await DATABASE_AGENT_TEMPLATE.formatMessages({
      messages: state.messages,
    });
    const response = await model.invoke(prompt, config);
    return { messages: [response] };
  };

  const dbShouldContinue = (state: typeof DBAgentState.State) => {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;

    if (lastMessage.tool_calls?.length) {
      if (state.retryCount >= 3) {
        return "done";
      }
      return "tools";
    }
    return "done";
  };

  const incrementRetry = async (state: typeof DBAgentState.State) => {
    return { retryCount: 1 };
  };

  return new StateGraph(DBAgentState)
    .addNode("model", dbCallModel)
    .addNode("tools", dbToolNode)
    .addNode("incrementRetry", incrementRetry)
    .addEdge(START, "model")
    .addConditionalEdges("model", dbShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "incrementRetry")
    .addEdge("incrementRetry", "model")
    .compile();
};

const databaseAgentSubgraph = createDatabaseAgentSubgraph();

export const databaseAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🗄️ Starting Database Agent Subgraph...");

  let messages = state.messages;
  if (state.summary) {
    messages = [new SystemMessage(`Summary of previous conversation: ${state.summary}`), ...messages];
  }

  const agentState = {
    messages: messages,
  };
  const result = await databaseAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

import { AIMessage } from '@langchain/core/messages';
import { Annotation, END, LangGraphRunnableConfig, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llm_model } from '../model';
import { RootState } from '../schema/state';
import { DATABASE_AGENT_TEMPLATE } from '../template';
import { executeQuery, getTableSchema, searchTables } from '../tools/database';

const DBAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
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
    return lastMessage.tool_calls?.length ? "tools" : "done";
  };

  return new StateGraph(DBAgentState)
    .addNode("model", dbCallModel)
    .addNode("tools", dbToolNode)
    .addEdge(START, "model")
    .addConditionalEdges("model", dbShouldContinue, { tools: "tools", done: END })
    .addEdge("tools", "model")
    .compile();
};

const databaseAgentSubgraph = createDatabaseAgentSubgraph();

export const databaseAgentNode = async (state: typeof RootState.State, config: LangGraphRunnableConfig) => {
  config.writer?.("🗄️ Starting Database Agent Subgraph...");
  const agentState = {
    messages: state.messages,
  };
  const result = await databaseAgentSubgraph.invoke(agentState, config);
  return {
    messages: result.messages,
    finalResult: result.messages[result.messages.length - 1]?.content || ""
  };
};

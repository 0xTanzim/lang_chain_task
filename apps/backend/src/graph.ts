import { END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import {
  analysisAgentNode,
  codingAgentNode,
  databaseAgentNode,
  generalAgentNode,
  ragAgentNode,
  routerNode,
  searchAgentNode,
  summarizerNode
} from "./node";
import { RootState } from "./schema/state";

// ========================================
// MASTER GRAPH NODES
// ========================================

const inputNode = async (state: typeof RootState.State) => {
  const last = state.messages[state.messages.length - 1];
  const content = typeof last?.content === "string" ? last.content : "";
  return { userInput: content };
};

// ========================================
// MASTER GRAPH
// ========================================

function routeToAgent(state: typeof RootState.State) {
  switch (state.routeDecision) {
    case "database": return "databaseAgent";
    case "analysis": return "analysisAgent";
    case "search": return "searchAgent";
    case "coding": return "codingAgent";
    case "rag": return "ragAgent";
    case "general":
    default: return "generalAgent";
  }
}

const checkpointer = new MemorySaver();

const masterGraph = new StateGraph(RootState)
  .addNode("input", inputNode)
  .addNode("router", routerNode)
  .addNode("databaseAgent", databaseAgentNode)
  .addNode("analysisAgent", analysisAgentNode)
  .addNode("searchAgent", searchAgentNode)
  .addNode("codingAgent", codingAgentNode)
  .addNode("ragAgent", ragAgentNode)
  .addNode("generalAgent", generalAgentNode)
  .addNode("summarizer", summarizerNode)

  .addEdge(START, "input")
  .addEdge("input", "router")
  .addConditionalEdges("router", routeToAgent, {
    databaseAgent: "databaseAgent",
    analysisAgent: "analysisAgent",
    searchAgent: "searchAgent",
    codingAgent: "codingAgent",
    ragAgent: "ragAgent",
    generalAgent: "generalAgent",
  })
  .addEdge("databaseAgent", "summarizer")
  .addEdge("analysisAgent", "summarizer")
  .addEdge("searchAgent", "summarizer")
  .addEdge("codingAgent", "summarizer")
  .addEdge("ragAgent", "summarizer")
  .addEdge("generalAgent", "summarizer")
  .addEdge("summarizer", END);

export const superAgentX = masterGraph.compile({
  checkpointer,
});

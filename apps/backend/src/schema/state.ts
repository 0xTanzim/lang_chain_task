import { Annotation, messagesStateReducer } from "@langchain/langgraph";

export const RootState = Annotation.Root({
  messages: Annotation<any[]>({
    reducer: messagesStateReducer,
    default: () => [],
  }),
  userInput: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  routeDecision: Annotation<"general" | "database" | "analysis" | "search" | "coding" | "rag">({
    value: (_left, right) => right,
    default: () => "general",
  }),
  confidence: Annotation<number>({
    value: (_left, right) => right,
    default: () => 1.0,
  }),
  dataScope: Annotation<"internal" | "external">({
    value: (_left, right) => right,
    default: () => "internal",
  }),
  finalResult: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  summary: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
});

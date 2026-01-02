import { Annotation } from "@langchain/langgraph";

export const RootState = Annotation.Root({
  messages: Annotation<any[]>({
    reducer: (a, b) => a.concat(b),
    default: () => [],
  }),
  userInput: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  routeDecision: Annotation<"general" | "database" | "analysis" | "search" | "coding">({
    value: (_left, right) => right,
    default: () => "general",
  }),
  finalResult: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
});

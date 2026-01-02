import { BaseMessage } from '@langchain/core/messages';
import { Annotation, messagesStateReducer } from '@langchain/langgraph';

export const AgentState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: messagesStateReducer,
    default: () => [],
  }),
  intent: Annotation<'GENERAL' | 'CODING' | 'DATABASE'>({
    reducer: (current, value) => value,
    default: () => 'GENERAL',
  }),
  selectedTools: Annotation<string[]>({
    reducer: (current, value) => value,
    default: () => [],
  }),
  ragContext: Annotation<string[]>({
    reducer: (current, value) => value,
    default: () => [],
  }),
  retryCount: Annotation<number>({
    reducer: (current, value) => (value !== undefined ? value : current),
    default: () => 0,
  }),
});

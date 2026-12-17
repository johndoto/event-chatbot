/** One message in a conversation, in the shape Ollama uses. */
export interface Message {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  /** Set by the model when it wants something looked up. */
  tool_calls?: ToolCall[];
  /** On a `tool` message: which lookup this is the result of. */
  tool_name?: string;
  thinking?: string;
}

export interface ToolCall {
  function: { name: string; arguments: Record<string, unknown> };
}

/** How a lookup is described to the model. `parameters` is a JSON Schema. */
export interface Tool {
  type: 'function';
  function: { name: string; description: string; parameters: object };
}

/** Sends a conversation to a model and returns its next message. */
export type AskModel = (messages: Message[], tools: Tool[]) => Promise<Message>;

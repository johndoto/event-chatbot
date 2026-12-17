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

/** The best of three models on the practice questions: see the README. */
export const DEFAULT_MODEL = 'qwen3.5:27b';

/** Ollama or the model isn't there. The message says how to fix it, and the chat page shows it. */
export class ModelUnavailable extends Error {}

/**
 * Talks to a model running on this computer through Ollama. Nothing leaves the machine.
 * To use a hosted model instead, write another function that returns an AskModel.
 */
export function createOllama(options: {
  model: string;
  /** The same seed and question give the same answer. Leave it out for normal, varied chat. */
  seed?: number;
  /** A JSON Schema the reply must follow. Used by the judge in score/, not by the chat. */
  format?: object;
  url?: string;
  fetch?: typeof fetch;
}): AskModel {
  const { model, seed, format, url = 'http://127.0.0.1:11434', fetch: send = fetch } = options;

  return async (messages, tools) => {
    const response = await send(`${url}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        tools,
        stream: false,
        think: false,
        ...(format ? { format } : {}),
        // Low temperature: steady answers matter more here than creative ones.
        options: { temperature: 0.2, num_ctx: 8192, ...(seed === undefined ? {} : { seed }) },
      }),
    }).catch(() => {
      throw new ModelUnavailable("The local model isn't running. Start the Ollama app, then ask again.");
    });

    const body = (await response.json()) as { message: Message; error?: string };
    if (response.status === 404) {
      throw new ModelUnavailable(`The model isn't downloaded yet. Run: ollama pull ${model}`);
    }
    if (!response.ok) throw new Error(`Ollama: ${body.error}`);
    return body.message;
  };
}

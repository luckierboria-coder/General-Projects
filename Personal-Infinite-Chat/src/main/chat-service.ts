import type { ChatUpdate, ModelChoice, Result } from "../shared/api.js";
import type { ConversationService, ConversationSummary } from "./conversation-service.js";
import type { MemoryService } from "./memory-service.js";
import type { ContextEngine } from "./context-engine.js";
import type { ProviderAdapter } from "./provider-adapter.js";

const MESSAGE_LIMIT = 2 * 1024 * 1024;
const fail = (code: string): Result<never> => ({ok:false,code});

export interface ChatGuidance {
  instructions: string;
  reviewedOutput?: string;
  onCompleted?(responseId: string, text: string): void;
}

interface ChatTask {
  controller: AbortController;
  accountId: string;
}

export class ChatService {
  private readonly tasks = new Map<string, ChatTask>();
  private readonly conversations: ConversationService;
  private readonly context: ContextEngine;
  private readonly memory?: MemoryService;
  private readonly adapter: ProviderAdapter;

  constructor(conversations: ConversationService, adapter: ProviderAdapter, context: ContextEngine, memory?: MemoryService) {
    this.conversations = conversations;
    this.adapter = adapter;
    this.context = context;
    this.memory = memory;
  }

  private provider(chat: ConversationSummary) {
    if (chat.status !== "active" || chat.provider !== "chatgpt-plan" || !chat.providerAccountId || chat.providerStatus !== "connected") return null;
    return {accountId:chat.providerAccountId,adapter:this.adapter};
  }

  models(id: unknown): Promise<Result<ModelChoice[]>> {
    const connection = this.provider(this.conversations.summary(id));
    if (!connection) return Promise.resolve(fail("provider_account_disconnected"));
    return connection.adapter.chatModels(connection.accountId,AbortSignal.timeout(60_000));
  }

  async send(id: unknown, model: unknown, content: unknown,
    publish: (update: ChatUpdate) => void, guidance?: ChatGuidance): Promise<Result<void>> {
    const {conversation, messages} = this.conversations.generation(id);
    const connection = this.provider(conversation);
    if (!connection) return fail("provider_account_disconnected");
    if (typeof model !== "string" || !model.trim() || model.length > 200) return fail("invalid_model");
    if (content !== null && (typeof content !== "string" || !content.trim() || content.length > MESSAGE_LIMIT))
      return fail("invalid_message_content");
    if (this.tasks.has(conversation.id)) return fail("chat_busy");
    if (this.tasks.size >= this.conversations.concurrency() || [...this.tasks.values()].filter(task => task.accountId === connection.accountId).length >= 3)
      return fail("provider_busy");
    if (content === null) {
      const last = messages.at(-1);
      if (last?.role !== "assistant" || !["failed","interrupted"].includes(last.status) ||
          !messages.some(message => message.role === "user")) return fail("retry_unavailable");
    }

    const {input,instructions,usage} = this.context.build({conversation,messages},model,content,guidance?.instructions,guidance?.reviewedOutput);
    const controller = new AbortController();
    const chatId = conversation.id;
    this.tasks.set(chatId,{controller,accountId:connection.accountId});
    try {
      const created = this.conversations.startTurn(chatId,model,content);
      const assistant = created.at(-1)!;
      publish({conversationId:chatId,messages:created,model,context:usage});
      if (created[0]?.role === "user" && this.memory) {
        try { this.memory.extract(chatId,created[0]); }
        catch {
          const failed = this.conversations.updateAssistant(chatId,assistant.id,"","failed");
          publish({conversationId:chatId,messages:[failed],model});
          return fail("memory_extract_failed");
        }
      }
      let text = "";
      let writeError = false;
      const response = await connection.adapter.streamChat({
        accountId:connection.accountId, model, input, instructions, signal:controller.signal,
        onDelta: delta => {
          if (controller.signal.aborted || !delta) return;
          if (text.length + delta.length > MESSAGE_LIMIT) {
            writeError = true;
            controller.abort();
            return;
          }
          try {
            const saved = this.conversations.updateAssistant(chatId,assistant.id,text+delta,"streaming");
            text = saved.content;
            publish({conversationId:chatId,messages:[saved],model});
          } catch {
            writeError = true;
            controller.abort();
          }
        }
      }).catch(() => fail("operation_failed"));

      const status = writeError ? "failed" : controller.signal.aborted ? "interrupted" :
        response.ok && response.value.text && response.value.text.length <= MESSAGE_LIMIT ? "complete" : "failed";
      const completed = status === "complete" && response.ok ? response.value : undefined;
      const saved = this.conversations.updateAssistant(chatId,assistant.id,completed?.text ?? text,status,
        completed?.responseId,completed?.usage);
      publish({conversationId:chatId,messages:[saved],model});
      if (completed) guidance?.onCompleted?.(saved.id,saved.content);
      if (status === "interrupted") return fail("cancelled");
      if (writeError) return fail("operation_failed");
      return completed ? {ok:true,value:undefined} : response.ok ? fail("response_incomplete") : response;
    } finally {
      this.tasks.delete(chatId);
    }
  }

  isActive(id: unknown): boolean {
    return typeof id === "string" && this.tasks.has(id);
  }

  cancel(id: unknown): Result<void> {
    const conversation = this.conversations.summary(id);
    this.tasks.get(conversation.id)?.controller.abort();
    return {ok:true,value:undefined};
  }

  close(): void {
    for (const task of this.tasks.values()) task.controller.abort();
  }
}

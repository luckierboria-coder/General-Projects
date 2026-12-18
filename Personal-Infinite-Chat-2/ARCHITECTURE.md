# PIC2 Architecture — 简体中文

## 1. 总体结构

PIC2 采用 Electron + React + TypeScript + SQLite 的本机优先结构。核心业务模块不依赖 UI；Electron main process 负责凭证、数据库、Provider、MCP Host、权限和进程 Broker；renderer 只通过受限 preload API 访问能力。

    User Message
      -> Context Engine
      -> Provider Adapter
      -> Structured function_call events
      -> Agent Runtime
      -> Permission Engine
      -> MCP Host / Client
      -> MCP Server (STDIO)
      -> Tool Result
      -> function_call_output
      -> Provider Adapter
      -> Final Assistant Message
      -> SQLite

## 2. 模块边界

- apps/desktop：Electron 主进程、preload、React UI、窗口生命周期。
- packages/core：共享契约、ID、事件、错误模型和运行时配置。
- packages/provider-adapters：SIWC Responses Provider、OpenAI API Provider、Mock Provider；统一声明模型能力。
- packages/agent-runtime：结构化工具调用状态机、循环上限、并发调度、取消、审批暂停/恢复、事件持久化。
- packages/mcp-host：MCP Server 注册、STDIO Transport、连接生命周期、tools/list、tools/call、状态、日志、Schema 版本和超时。
- mcp-servers/local-workspace：文件系统和程序执行工具；危险执行交由 Windows Process Broker。
- packages/permissions：工作区授权、敏感路径规则、Diff 审批、删除/PowerShell/网络确认。
- packages/process-broker：Windows 原生进程创建与隔离接口。
- packages/context-engine：Token 预算、最近完整轮次、分层摘要、历史检索和恢复。
- packages/memory-engine：跨聊天事实、偏好、项目参数、来源与版本；SQLite FTS5 优先。
- packages/database：SQLite migrations、repository、FTS5、事务与备份。

## 3. Provider Adapter 契约

Provider 必须声明 provider_id、connection_id、model_id、context_window、streaming、structured_tool_calling、tool_schema_mode、reasoning_efforts、default_reasoning_effort、cancellation、usage_reporting 和并发限制。SIWC 模型列表必须按当前授权账号调用 GET /v1/models 获取，只展示 visibility=list 的 slug/display_name；切换账号时重新获取，不跨账号复用缓存。GPT-6.2 Sol 默认 reasoning.effort=low，可按请求覆盖为 low/medium/high/xhigh/max。Low 仅代表较低推理开销的 Instant-like 配置，不等同于 ChatGPT UI Instant 的内部调度行为。

统一输出事件至少包含：
- text_delta
- tool_call_started / tool_call_arguments_delta / tool_call_completed
- usage
- response_completed
- response_incomplete
- provider_error

SIWC Plus Provider 使用 OAuth access token 调用官方 Responses API。HTTP 请求必须 store:false、stream:true，并在 input 中提供完整上下文；不得使用 previous_response_id。工具定义通过 additional_tools input item 或 namespace 提供。Provider 只把结构化 function_call 输出转换成规范事件。

OpenAI API Provider 使用独立 API Key 和标准 Responses API。不得自动使用 Plus 凭证或作为 Plus 的隐式备用通道。Mock Provider 只用于确定性集成测试。

## 4. Agent Runtime

1. Context Engine 构建输入历史、当前工具目录版本、摘要和相关记忆。
2. Provider 返回流式事件；Runtime 只在 function_call 参数完整且 Schema 校验通过后才执行。
3. Runtime 解析工具命名空间和 server/tool 映射，校验 JSON Schema、权限、会话归属和工具目录版本。
4. 需要审批的调用暂停当前 turn，并向 UI 展示参数、工作区、命令和风险。
5. 获批后由 MCP Client 调用实际 MCP Server；超时、取消和异常均生成结构化结果。
6. 工具结果按 Token 预算裁剪；完整结果保存在本机日志，模型只收到必要片段，并明确标记为不可信数据。
7. Runtime 将 function_call_output 追加到输入，继续请求模型，直到最终消息、取消、超时或达到循环上限。

每个 turn 设定最大工具调用数、最大轮次、总时限、并发上限和输出 Token 上限，避免循环调用或工具输出耗尽上下文。

## 5. MCP Host

首选官方 MCP TypeScript SDK v2.5.0：@modelcontextprotocol/client 与 @modelcontextprotocol/server。首批使用 STDIO Transport；后续再评估 Streamable HTTP。

每个 MCP Server 配置包含唯一 server_id、显示名、command、args、cwd、受控 env、transport、启动超时、工具超时、自动启动策略和信任状态。Server 启动后执行 MCP initialize 与 tools/list；监听工具列表变更通知。Server 与工具名通过命名空间避免冲突。

Provider 不直接访问本机 MCP Server。MCP Host 将真实发现的 JSON Schema 映射成函数工具；每个工具同时携带 Server trustLevel（默认 untrusted）。只有经用户审核标记 trusted 的 Server，其声明为只读的工具才可由默认策略自动放行。Provider 返回 function_call 后由 Runtime 调用 MCP Client.callTool。M1 的直接 STDIO 启动仅允许测试专用开关；生产默认禁用，直到 M2 Process Broker 完成。这样既符合 SIWC 预览限制，也保持真正的 MCP 协议执行。

## 6. 数据模型

核心表（具体字段在 M1 migrations 中冻结）：
- profiles：本机用户档案。
- provider_connections：每个档案的独立 Provider 授权；凭证只保存 OS 加密引用。
- conversations：模型、Provider Connection、工作区、摘要版本和状态。
- messages：永久原始消息及严格递增 sequence。
- response_items：结构化输出项、function_call 和 function_call_output。
- tool_calls：server/tool、arguments、approval、状态、耗时、输出引用和错误。
- mcp_servers：Server 配置、信任状态和配置版本。
- summaries / summary_sources：多级摘要及来源消息范围。
- memories / memory_versions / memory_sources：独立长期记忆与来源。
- tasks：可恢复的后台任务、取消状态和运行记录。

所有业务表均带 profile_id；conversation 子表通过外键关联 conversation_id，并在 Repository 层强制验证 profile_id。原始历史不因压缩而删除。

## 7. 上下文与记忆

SIWC HTTP 路线不支持 previous_response_id，因此每次请求由 Context Engine 重新组装完整 input。保留最近完整轮次，按 Token 预算选择历史摘要和相关消息；每级摘要记录来源 sequence、覆盖范围、版本和生成方式。未知 Token 用量必须标记为估算值。

Memory Engine 独立于 summaries。先用 SQLite FTS5、分类和来源权重检索；只有词法检索验证不足时才引入本地 Embedding。记忆修改产生新版本，删除有审计记录。

## 8. 并发与隔离

每个 conversation 有独立 turn 状态、输入历史、摘要、取消控制器和 Provider Connection 绑定。多个聊天可以并发运行；同一账号的请求由 Provider 层按已知额度/并发策略限流。一个聊天取消不得影响其他聊天。不同账号的凭证、连接和记忆绝不合并。

---

# PIC2 Architecture — English

## 1. Overall structure

PIC2 uses a local-first Electron + React + TypeScript + SQLite architecture. Core logic is UI-independent. Electron main owns credentials, database, Providers, MCP Host, permissions and the process broker; the renderer accesses capabilities only through a restricted preload API.

    User Message
      -> Context Engine
      -> Provider Adapter
      -> Structured function_call events
      -> Agent Runtime
      -> Permission Engine
      -> MCP Host / Client
      -> MCP Server (STDIO)
      -> Tool Result
      -> function_call_output
      -> Provider Adapter
      -> Final Assistant Message
      -> SQLite

## 2. Module boundaries

- apps/desktop: Electron main process, preload, React UI and window lifecycle.
- packages/core: shared contracts, IDs, events, errors and runtime configuration.
- packages/provider-adapters: SIWC Responses Provider, OpenAI API Provider and Mock Provider; unified model capability declarations.
- packages/agent-runtime: structured tool-call state machine, loop limits, concurrency, cancellation, approval pause/resume and event persistence.
- packages/mcp-host: MCP Server registry, STDIO transport, connection lifecycle, tools/list, tools/call, status, logs, schema versions and timeouts.
- mcp-servers/local-workspace: filesystem and program-execution tools; risky execution goes through the Windows Process Broker.
- packages/permissions: workspace grants, sensitive-path rules, diff approvals and delete/PowerShell/network confirmations.
- packages/process-broker: native Windows process creation and isolation interface.
- packages/context-engine: token budgets, recent complete turns, hierarchical summaries, history retrieval and restoration.
- packages/memory-engine: cross-chat facts, preferences, project parameters, provenance and versions; SQLite FTS5 first.
- packages/database: SQLite migrations, repositories, FTS5, transactions and backups.

## 3. Provider Adapter contract

Every Provider exposes listModels() and declares provider_id, connection_id, model_id, context_window, streaming, structured_tool_calling, tool_schema_mode, reasoning_efforts, default_reasoning_effort, cancellation, usage_reporting and concurrency limits. SIWC model discovery calls GET /v1/models for the currently authorized account and displays only entries with visibility=list, using slug as model ID and display_name as the label. Refresh on account switch; never reuse a catalog across accounts. GPT-6.2 Sol defaults to reasoning.effort=low, overridable per request with low/medium/high/xhigh/max. Low is an Instant-like lower-effort profile, not an assertion that ChatGPT UI Instant routing/scheduling is replicated. Unknown model capabilities default to unsupported until verified.

Normalized events include text_delta, tool_call_started / tool_call_arguments_delta / tool_call_completed, usage, response_completed, response_incomplete and provider_error.

The SIWC Plus Provider uses an OAuth access token with the official Responses API. HTTP requests must use store:false and stream:true and include the complete context in input; previous_response_id is not allowed. Tools are supplied through additional_tools input items or namespaces. Only structured function_call outputs become normalized tool events.

The OpenAI API Provider uses a separate API key and standard Responses API. It never silently uses Plus credentials or acts as an implicit Plus fallback. The Mock Provider is for deterministic integration tests only.

## 4. Agent Runtime

1. Context Engine builds the input history, current tool-catalog revision, summaries and relevant memories.
2. Provider emits streaming events. Runtime executes only after function_call arguments are complete and schema validation passes.
3. Runtime resolves namespace and server/tool mapping, validates JSON Schema, permissions, conversation ownership and tool-catalog revision.
4. Calls requiring approval pause the turn and show arguments, workspace, command and risk in the UI.
5. After approval, the MCP Client calls the actual MCP Server. Timeout, cancellation and errors produce structured results.
6. Tool output is budgeted. The complete result is stored locally; the model receives only the necessary excerpt, marked as untrusted data.
7. Runtime appends function_call_output and continues until a final message, cancellation, timeout or loop limit.

Each turn has maximum tool calls, loop count, total duration, concurrency and output-token limits to prevent runaway loops and context exhaustion.

## 5. MCP Host

Use the official MCP TypeScript SDK v2.5.0: @modelcontextprotocol/client and @modelcontextprotocol/server. Start with STDIO Transport and evaluate Streamable HTTP later.

Each MCP Server definition includes server_id, display name, command, args, cwd, controlled environment, transport, startup timeout, tool timeout, auto-start policy and trust state. After startup, perform MCP initialize and tools/list and listen for tool-list-change notifications. Namespace server and tool names to prevent collisions.

Providers do not connect directly to local MCP Servers. MCP Host maps schemas actually discovered from servers into function tools. Runtime dispatches structured function_call results through MCP Client.callTool. This respects SIWC preview restrictions while retaining real MCP protocol execution.

## 6. Data model

Core tables (exact columns are frozen in M1 migrations):
- profiles: local user profiles.
- provider_connections: independent Provider authorizations per profile; credentials are referenced only through OS-protected storage.
- conversations: model, Provider Connection, workspace, summary revision and status.
- messages: permanent original messages with strictly increasing sequence.
- response_items: structured output items, function_call and function_call_output.
- tool_calls: server/tool, arguments, approval, state, duration, output reference and error.
- mcp_servers: server configuration, trust state and config revision.
- summaries / summary_sources: hierarchical summaries and source message ranges.
- memories / memory_versions / memory_sources: independent long-term memories and provenance.
- tasks: resumable background tasks, cancellation state and run history.

Every business table carries profile_id. Conversation child records reference conversation_id and are checked against profile_id in the Repository layer. Original history is never deleted by compaction.

## 7. Context and memory

The SIWC HTTP route does not support previous_response_id, so Context Engine rebuilds the full input for every request. Keep recent complete turns and select older summaries and related messages within the token budget. Each summary level records source sequence, coverage, revision and generation method. Unknown usage must be labeled as an estimate.

Memory Engine is independent of summaries. Start with SQLite FTS5, categories and provenance weights; add local Embeddings only if lexical retrieval proves insufficient. Memory edits create new versions; deletions are audited.

## 8. Concurrency and isolation

Each conversation has an independent turn state, input history, summaries, cancellation controller and Provider Connection binding. Multiple chats may run concurrently; requests on the same account are throttled according to known limits. Cancelling one chat must not affect others. Credentials, connections and memories from different accounts are never merged.

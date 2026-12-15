# 路线 — 简体中文

| 阶段 | 交付与验收 | 状态 |
|---|---|---|
| M0.0 | Electron 桌面壳、SQLite schema/migrations、默认本地档案、账号隔离、消息持久化/顺序、FTS5、自动测试、Windows 构建 | Windows CI 全部通过 |
| M0.1 | 官方 SIWC 登录/刷新/撤销、Windows DPAPI CredentialEncryption、账号档案管理、模型发现、流式响应；M0.1b 独立 API Key 接入、DPAPI 加密、验证、模型发现及 Responses 流式测试 | M0.1a/M0.1b Windows CI 均通过；真实 Plus/API Key 实测待做 |
| M0.2a | 持久化多聊天工作区、Provider 选择、会话管理、历史搜索 | Windows CI Run 49261212047 通过 |
| M0.2b | 完整聊天发送/流式响应/取消；统一 Model Provider 与 Agent Orchestrator 接口；API Key 通道接入 Responses API tool calling；工具调用和 tool result 持久化 | 进行中；聊天发送尚未接入 |
| M0.2c | Local Agent：工作区授权、只读目录/文件工具、逐次确认的文件写入/程序/PowerShell 执行、参数校验、取消、回归测试；将模型 tool call 与本机工具执行闭环 | 工具执行基础层已实现，Windows CI 待验证；模型闭环待 M0.2b |
| M0.2d | 多会话并发调度、崩溃恢复、导入导出、Windows 安装包 | 未开始 |
| M1 | token 预算、上下文组装、自动压缩/延续；多轮压缩仍保留全部原文并通过长对话回归 | 未开始 |
| M2 | 全文+语义+时间检索、记忆提取/更新/废弃、消息溯源、可控跨聊天共享 | 未开始 |
| M3 | 并发、隐私、备份/恢复、迁移、长时间运行和用户验收 | 未开始 |
| B | Web/跨设备前端复用核心；SIWC 请求必须由用户控制的运行时发起；未来本地工具只能由明确配对的用户控制节点执行 | 后续阶段 |

## 架构原则

分层为 UI、Conversation Service、Context Engine、Memory Engine、Storage、Model Provider、Agent Orchestrator、Local Agent、Credential Store 和可选 Sync。A 使用本地数据层与本地执行运行时；B 只替换展示与存储传输适配层，不重写上下文引擎。Local Agent 只在本机主进程运行；工作区由用户显式授权，文件工具强制路径范围，写入/进程/PowerShell 每次确认。子进程没有 OS 级沙箱，确认提示必须说明其可能访问工作区外资源。所有查询必须带 profile scope；同一对话消息写入事务化；不同对话可并发。

Provider 必须显式声明工具调用能力。OpenAI API Key 通道计划使用 Responses API tool calling；固定版本 SIWC DevKit 当前未暴露 tools 参数，不修改 vendor、不绕过官方授权流程，在得到受支持接口前 Plus 通道不启用模型自动工具调用。

“无限”指逻辑历史不设固定条数上限，实际受磁盘、模型上下文窗口和服务商限制。检索/摘要可能遗漏，因此原文不可变、记忆需溯源。默认不上传历史，不自动切换付费通道。

---

# Roadmap — English

| Phase | Delivery and acceptance | Status |
|---|---|---|
| M0.0 | Electron shell, SQLite schema/migrations, default local profile, account isolation, persistent/sequenced messages, FTS5, automated tests and Windows build | Windows CI passed |
| M0.1 | Official SIWC sign-in/refresh/revocation, Windows DPAPI CredentialEncryption, account profiles, model discovery and streaming; M0.1b separate API-key integration, DPAPI encryption, verification, model discovery and Responses streaming tests | M0.1a/M0.1b Windows CI passed; live Plus/API-key tests pending |
| M0.2a | Persistent multi-chat workspace, provider selection, conversation management and history search | Windows CI Run 49261212047 passed |
| M0.2b | Full chat send/stream/cancel; provider-neutral Model Provider and Agent Orchestrator interfaces; Responses API tool calling for the API-key channel; persisted tool calls and tool results | In progress; chat sending is not wired yet |
| M0.2c | Local Agent: workspace authorization, read-only directory/file tools, per-call-approved file writes/process/PowerShell, argument validation, cancellation and regression tests; close the model-tool-call to local-execution loop | Execution foundation implemented, Windows CI pending; model loop depends on M0.2b |
| M0.2d | Multi-chat concurrency scheduling, crash recovery, import/export and Windows installer | Not started |
| M1 | Token budgeting, context assembly, automatic compaction/continuation; long-chat regression proves raw history survives repeated compaction | Not started |
| M2 | Full-text, semantic and temporal retrieval, memory extraction/revision/supersession, message provenance and controlled cross-chat sharing | Not started |
| M3 | Concurrency, privacy, backup/restore, migration, endurance and user acceptance | Not started |
| B | Web/cross-device frontend reuses the core; SIWC requests originate from a user-controlled runtime; future local tools run only on an explicitly paired user-controlled node | Later phase |

## Architecture principles

Layers: UI, Conversation Service, Context Engine, Memory Engine, Storage, Model Provider, Agent Orchestrator, Local Agent, Credential Store and optional Sync. A uses local storage and a local execution runtime; B changes presentation and storage-transport adapters, not the context engine. Local Agent runs only in the local main process. Users explicitly authorize workspaces; file tools enforce path scope; every write/process/PowerShell run requires approval. Child processes are not OS-sandboxed, and approval prompts must disclose that they may access resources outside the workspace. Every query carries profile scope; writes within one conversation are transactional; different conversations may run concurrently.

Providers must explicitly declare tool-calling capability. The OpenAI API-key channel is planned to use Responses API tool calling. The pinned SIWC DevKit does not expose tools; do not modify vendor code or bypass official authorization. Keep model-driven tool calling disabled on the Plus channel until a supported interface exists.

“Infinite” means no fixed logical message-count limit, subject to disk, model context windows and provider limits. Retrieval/summaries may omit details, so raw history is immutable and memories require provenance. No history upload by default and no automatic paid-channel fallback.

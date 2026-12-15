# PIC2 — Personal Infinite Chat 2

## 简体中文

PIC2 是 PIC1 的下一代独立实现，目标是建立本机优先、长期持久化、具备原生结构化工具调用与 MCP 能力的个人 AI Agent 桌面平台。PIC2 与 PIC1 分目录、分数据库、分构建、分发布；不得修改 PIC1 的运行逻辑。

### 当前状态

- **M0 技术审计与架构设计：完成（文档审计，不等于真实账号端到端验证）。**
- **M1 基础架构：端到端首轮 CI 已通过；安全加固和补充测试进行中，尚未最终验收。**
- ChatGPT Plus 原生工具调用的可行路线已确认：使用官方 SIWC OAuth 授权后，直接调用官方 Responses API，并按 SIWC 预览规范通过 input 中的 additional_tools 项提供函数工具。PIC1 固定版 DevKit 本身不暴露此接口。
- 本地 MCP 工具将由 PIC2 的 MCP Host/Client 发现和调用，再映射为模型可识别的结构化函数工具。禁止使用普通文本 JSON 代码块模拟 Tool Calling。
- Windows 进程隔离选定 AppContainer + Job Objects 作为实施方向；尚未完成原生 Broker 实测，不得宣称沙箱已经实现。

### 核心原则

1. 聊天原文永久保留；摘要只压缩上下文，不替代原文。
2. ChatGPT Plus、OpenAI API 和测试 Provider 独立授权、独立计费/额度、独立能力声明；禁止自动回退或账号轮换。
3. 只把 MCP Server 实际发现的工具 Schema 暴露给模型；每次调用都经过权限策略和结果审计。
4. 默认只访问用户明确授权的工作目录；危险写入、删除、命令执行和 PowerShell 遵循独立确认。
5. SQLite 是 PIC2 的本机持久化主库；长期记忆与对话摘要是两个独立系统。

### 项目文档

- [AGENTS.md](AGENTS.md)：开发约束与接手规则
- [ARCHITECTURE.md](ARCHITECTURE.md)：系统架构与数据流
- [ROADMAP.md](ROADMAP.md)：阶段目标
- [PROGRESS.md](PROGRESS.md)：真实进度和验证证据
- [M0 技术审计](docs/M0-TECHNICAL-AUDIT.md)
- [Provider 可行性报告](docs/PROVIDER-FEASIBILITY.md)
- [Windows 安全设计](docs/SECURITY.md)
- [决策记录](docs/DECISIONS.md)

### 开发与验证

所有开发、编译、测试和 CI 必须在本仓库 GitHub 分支完成。PIC2 使用自己的 package-lock、工作流和安装包，不复用 PIC1 的运行时或数据库。

M1 目标：使用模拟 Provider 发出真实结构化 function_call 事件，经 MCP TypeScript SDK 调用测试 MCP Server，接收工具结果并继续生成最终回复。此项通过 GitHub Actions 后，才可标记 M1 验收通过。

### 许可

PIC2 自有代码遵循仓库根目录 MIT 许可。MCP TypeScript SDK 为 Apache-2.0；OpenAI Node SDK 为 MIT。PIC2 不复制或打包 PIC1 的 SIWC DevKit（其上游为 Noncommercial License）；PIC2 将依据 OpenAI 公开 SIWC 文档独立实现 OAuth 客户端。OpenAI 服务使用仍受其服务条款及 ChatGPT 计划额度限制。

---

## English

PIC2 is the independent next-generation implementation of PIC1: a local-first, persistent personal AI Agent desktop platform with native structured tool calling and MCP. PIC2 has its own directory, database, build and release pipeline. It must not modify PIC1 runtime behavior.

### Current status

- **M0 technical audit and architecture: complete (documentary audit; not live-account end-to-end validation).**
- **M1 foundation: accepted.** Windows CI Run 49490363431 passed type checking, 9 tests and Electron bundle build. Live SIWC authorization and the production Process Broker remain pending.
- A supported ChatGPT Plus tool-calling route has been identified: use official SIWC OAuth authorization, call the official Responses API directly, and provide function tools through input additional_tools items as required by the SIWC preview. PIC1's pinned DevKit does not expose this interface.
- PIC2's MCP Host/Client will discover and call local MCP tools, then map their schemas to structured model function tools. Plain-text JSON code blocks are not Tool Calling.
- AppContainer + Job Objects is the selected Windows process-isolation direction. The native broker has not been tested; do not claim sandboxing is implemented.

### Core principles

1. Preserve original chat history permanently; summaries compress context but never replace source messages.
2. ChatGPT Plus, OpenAI API and test Providers have independent authorization, quota/billing and capability declarations. No automatic fallback or account rotation.
3. Expose only schemas discovered from actual MCP Servers; enforce permission policy and audit every call.
4. Restrict access to explicitly authorized workspaces. Risky writes, deletes, command execution and PowerShell require separate approvals.
5. SQLite is PIC2's local persistence store. Long-term memory and conversation summaries remain separate systems.

### Project documents

- [AGENTS.md](AGENTS.md): development constraints and handoff rules
- [ARCHITECTURE.md](ARCHITECTURE.md): architecture and data flow
- [ROADMAP.md](ROADMAP.md): milestones
- [PROGRESS.md](PROGRESS.md): verified status and evidence
- [M0 technical audit](docs/M0-TECHNICAL-AUDIT.md)
- [Provider feasibility report](docs/PROVIDER-FEASIBILITY.md)
- [Windows security design](docs/SECURITY.md)
- [Decision records](docs/DECISIONS.md)

### Development and verification

All development, builds, tests and CI run on GitHub branches in this repository. PIC2 owns its package-lock, workflow and installer; it does not reuse PIC1 runtime or database.

M1 foundation acceptance: passed in Windows CI Run 49490363431. A Mock Provider emitted a structured function_call; Agent Runtime validated arguments, called a real test MCP Server through the MCP TypeScript SDK, received function_call_output and completed the turn. Six test files / nine tests passed, desktop TypeScript checking and Electron bundle layout checks passed. See [M1 acceptance evidence](docs/M1-ACCEPTANCE.md).

This acceptance is limited to the foundation. Live SIWC OAuth/model calls, the production AppContainer Process Broker, local tools, context compaction, long-term memory, multi-account UI and Windows installer are not complete.

### License

PIC2 first-party code follows the repository-root MIT license. The MCP TypeScript SDK is Apache-2.0 and the OpenAI Node SDK is MIT. PIC2 does not copy or bundle PIC1's SIWC DevKit (upstream Noncommercial License); it will independently implement the OAuth client from OpenAI's public SIWC documentation. OpenAI service use remains subject to service terms and ChatGPT plan limits.

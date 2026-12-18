# M0 Technical Audit — 简体中文

审计日期：2026-12-15。目标：确认 PIC1 可复用成果、SIWC Plus 原生工具调用路线、官方 MCP SDK 和 Windows 本机执行安全边界。所有 PIC1 检查均为只读。

## 1. GitHub 与 PIC1 现状

- 仓库：luckierboria-coder/General-Projects。
- main 基线：955538ef872615f67c9f316f9f8437e99b8a6659。
- PIC1 权威分支：feature/pic-chat-engine；本次审计分支头：dafdd84c12dfd1005b95cb69c1eda9ce14ad1391。
- PIC1 路径：Personal-Infinite-Chat/。
- PIC1 的 Windows CI Run 49447513751 在其进度文档中记录为通过：类型检查、29 项离线测试、Electron 构建、打包运行冒烟、NSIS 安装器构建及安装/重装/卸载验证。真实 Plus 账号和用户设备验收仍未完成。
- PIC2 从 main 建立独立分支，避免把 PIC1 尚未合并到 main 的提交带入 PIC2 PR。

### PIC1 可复用的设计/代码成果

- Electron + React + TypeScript 桌面框架。
- SQLite 持久化、聊天/账号/档案数据模型、凭证加密、备份和恢复。
- 流式聊天、并发聊天管理、Token 预算、近期轮次保留、历史摘要、历史搜索。
- 长期记忆、来源追溯、版本化记忆、SQLite FTS5。
- Windows NSIS 安装流程和 GitHub Actions 测试经验。
- 可审计参考文件包括 provider-adapter.ts、context-engine.ts、token-budget.ts、database.ts、conversation-service.ts、memory-service.ts、local-agent-service.ts 和 local-chat-tools.ts。

### PIC1 必须替换而非沿用的过渡方案

PIC1 的 local-chat-tools.ts 通过解析完整助理文本中的 pic-local-tool JSON 代码块识别本机操作提议；它不是 Provider 原生结构化 Tool Calling。PIC1 的 provider-adapter.ts 调用 SIWC DevKit 的 streamResponse 文本接口，没有传递 tools，也没有暴露 function_call 事件。LOCAL-AGENT.md 说明文件/进程操作通过本机人工确认，但子进程没有 OS 级沙箱。

因此 PIC2 不复制该文本提议协议。PIC1 的数据库/上下文/记忆设计可作为审计参考；任何代码复用必须逐文件审查、补充测试并保持 PIC1 不变。

## 2. SIWC DevKit 源码审计

- 上游仓库：https://github.com/openai/sign-in-with-chatgpt-devkit
- PIC1 固定 commit：0a36fefeb913055c8c7a1a29b63d82b96b2e841a。
- 本次检查时，上游 main 也指向该 commit。
- packages/local/package.json：@siwc/local 0.1.0，private，Node >=22。
- 上游 LICENSE 是 Sign-in with ChatGPT DevKit Noncommercial License 1.0；它不是仓库根 MIT 许可的一部分。
- 公开导出的 ChatGPTClient/StreamResponseOptions 提供登录档案、模型列表和 streamResponse 等功能，但没有公开 access-token getter、原始 Responses 请求透传、tools、tool_choice 或 function_call 事件回调。
- responses.ts 构造的请求只包含 model、input、instructions、store:false、stream:true；流处理重点为文本增量、完成和错误事件。

结论：PIC1 固定 DevKit wrapper 不具备 PIC2 所需的结构化工具调用接口。不能通过给 streamResponse 传入额外字段来假定其会被透传；实现也会重新构造请求对象。

## 3. 官方 SIWC 直接 Responses 路线

OpenAI 官方文档《Preview limitations》明确规定，ChatGPT plan 通过 SIWC 访问 https://api.openai.com/v1 时：
- HTTP 请求必须 store:false、stream:true。
- 每次请求 input 必须携带所需完整上下文；HTTP 不支持 previous_response_id。
- function/custom tools 可通过 namespace 分组，或通过 input additional_tools 项提供。
- hosted MCP/connectors、tool_search、Code Interpreter、file search、原生 computer use、image generation 等不在该预览路线支持范围内。
- Codex app-server 是另一个官方本机 Agent 路线，可运行本地 shell/MCP；但 PIC2 选择直接 Responses API，以保留自有 Agent Runtime、Context Engine 和统一 Provider Adapter。

PIC2 将依据官方 SIWC OAuth 文档实现独立公开客户端：loopback 127.0.0.1 callback、PKCE S256、state、nonce、dynamic_agent_client 首次注册、保存签发 client_id、OIDC ID Token 校验、检查 chatgpt.tokens.use.direct scope、refresh-token 轮换与撤销。PIC2 不读取 PIC1 的私有凭证文件，不复用 PIC1 client_id，也不绕过授权。

Direct Responses Provider 使用官方 OpenAI Node SDK，将真实 MCP tools/list Schema 作为 additional_tools/namespace function 定义提交。模型返回结构化 function_call 项及流事件后，由 Agent Runtime 通过 MCP Client.callTool 执行，并将结果作为 function_call_output 回传。它不是文本 JSON 模拟。

## 4. MCP SDK 审计

官方仓库：https://github.com/modelcontextprotocol/typescript-sdk

本次检查版本为 v2.5.0，拆分为：
- @modelcontextprotocol/client
- @modelcontextprotocol/server

两者声明 Apache-2.0，Node >=20。PIC2 Node 24 环境满足版本要求。MCP Host 使用 Client + StdioClientTransport 管理外部 Server，使用 tools/list 获取实际工具 Schema，使用 tools/call 执行；必须管理连接、超时、取消、工具目录变更和 Server 生命周期。

## 5. Windows 执行安全审计

Microsoft Job Objects 文档确认 Job 可把进程组作为单位管理，默认子进程继承 Job，可限制资源，并通过 JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE 终止整个 Job。Job Object 本身不提供文件系统或网络沙箱。

Microsoft AppContainer 文档与 UpdateProcThreadAttribute API 确认，可通过 CreateAppContainerProfile、SECURITY_CAPABILITIES 和 PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES 创建 AppContainer 进程，并按 SID 授予指定目录访问权。AppContainer 是 OS 级隔离边界，不是 VM；不能宣称等同于完整虚拟机隔离。

PIC2 选择的实施方向：
1. 原生 Process Broker 使用 STARTUPINFOEX 创建 AppContainer 进程。
2. 将进程加入 Job Object，启用 kill-on-close、运行时限和资源上限；不允许 breakaway。
3. 只给 AppContainer SID 授予授权工作区的 ACL；程序目录只授予必要读取/执行权限。
4. 网络能力默认关闭；只有获批的网络任务才附加 internetClient 等能力。
5. MCP Server 使用受控环境白名单，不继承 SIWC/API 凭证。
6. AppContainer 不可用或进程无法被正确隔离时，必须失败关闭；任何降低隔离等级的模式都需要明确告知并确认。

该方案尚未在 Windows CI 或用户设备完成原生验证。M2 必须制作 Broker PoC，并验证目录逃逸、reparse point、进程树终止、网络能力和 Git/Node/Python/.NET 工具链兼容性。

## 6. 审计结论

- PIC1 的持久化、上下文、记忆和桌面框架可作为参考，但文本提议通道不进入 PIC2。
- PIC1 固定 SIWC DevKit 不支持结构化 Tool Calling；官方 SIWC 直接 Responses 路线支持 additional_tools，因此 ChatGPT Plus 原生函数调用可行。
- PIC2 将自行实现公开 OAuth 客户端，并使用正式结构化 function_call/function_call_output 往返。
- MCP 采用官方 TypeScript SDK v2.5.0，STDIO 优先。
- Windows 进程隔离采用 AppContainer + Job Objects，待 M2 实测。
- M0 已完成文档与接口审计；真实 SIWC 登录、真实模型工具调用、MCP 端到端和 OS 沙箱均未完成实测。

---

# M0 Technical Audit — English

Audit date: 2026-12-15. Scope: reusable PIC1 work, native SIWC Plus tool-calling feasibility, official MCP SDK and Windows local-execution boundaries. PIC1 was inspected read-only.

## 1. GitHub and PIC1 status

- Repository: luckierboria-coder/General-Projects.
- Main baseline: 955538ef872615f67c9f316f9f8437e99b8a6659.
- PIC1 authoritative branch: feature/pic-chat-engine; audited branch head: dafdd84c12dfd1005b95cb69c1eda9ce14ad1391.
- PIC1 path: Personal-Infinite-Chat/.
- PIC1's PROGRESS records Windows CI Run 49447513751 as passing: type checking, 29 offline tests, Electron build, packaged runtime smoke test, NSIS installer build and install/reinstall/uninstall validation. Live Plus account and user-device acceptance remain pending.
- PIC2 was branched from main to avoid importing PIC1 commits that have not been merged into main.

### Reusable PIC1 designs and code

- Electron + React + TypeScript desktop shell.
- SQLite persistence, chat/account/profile models, credential encryption, backup and recovery.
- Streaming chat, concurrent conversation management, token budgets, recent-turn retention, historical summaries and search.
- Long-term memory, provenance, versioned memories and SQLite FTS5.
- Windows NSIS installer and GitHub Actions testing experience.
- Audited reference files include provider-adapter.ts, context-engine.ts, token-budget.ts, database.ts, conversation-service.ts, memory-service.ts, local-agent-service.ts and local-chat-tools.ts.

### PIC1 transition mechanism to replace

PIC1 local-chat-tools.ts parses a pic-local-tool JSON code block inside a completed assistant text response. This is not Provider-native structured Tool Calling. PIC1 provider-adapter.ts calls the SIWC DevKit's text-only streamResponse interface; it neither sends tools nor exposes function_call events. LOCAL-AGENT.md documents manual confirmation for file/process operations but also states that child processes have no OS-level sandbox.

PIC2 will not copy this text-proposal protocol. PIC1's database/context/memory designs are audit references; any code reuse requires file-level review and regression tests, while PIC1 remains unchanged.

## 2. SIWC DevKit source audit

- Upstream: https://github.com/openai/sign-in-with-chatgpt-devkit
- PIC1 pinned commit: 0a36fefeb913055c8c7a1a29b63d82b96b2e841a.
- Upstream main pointed to the same commit at audit time.
- packages/local/package.json: @siwc/local 0.1.0, private, Node >=22.
- Upstream LICENSE is Sign in with ChatGPT DevKit Noncommercial License 1.0; it is not covered by the repository-root MIT license.
- Public ChatGPTClient/StreamResponseOptions expose account/profile, model-list and streamResponse operations, but no public access-token getter, raw Responses request passthrough, tools, tool_choice or function_call event callback.
- responses.ts constructs a request containing only model, input, instructions, store:false and stream:true; its stream handling focuses on text deltas, completion and errors.

Conclusion: PIC1's pinned DevKit wrapper does not expose the structured tool interface PIC2 needs. Passing extra properties to streamResponse cannot be assumed to work; the implementation reconstructs the request.

## 3. Official direct SIWC Responses route

OpenAI's official Preview limitations document states that ChatGPT plan usage through SIWC at https://api.openai.com/v1:
- HTTP requests must use store:false and stream:true.
- Each request's input must include the required full context; previous_response_id is not supported over HTTP.
- Function/custom tools may be grouped in namespaces or supplied through input additional_tools items.
- Hosted MCP/connectors, tool_search, Code Interpreter, file search, native computer use, image generation and other listed features are not supported on this preview route.
- Codex app-server is another official local Agent route and can run local shell/MCP tools. PIC2 chooses direct Responses API to retain its own Agent Runtime, Context Engine and unified Provider Adapter.

PIC2 will implement an independent public SIWC OAuth client using the documented flow: loopback 127.0.0.1 callback, PKCE S256, state, nonce, dynamic_agent_client for first registration, retention of the issued client_id, OIDC ID-token validation, chatgpt.tokens.use.direct scope verification, refresh-token rotation and revocation. PIC2 will not read PIC1 private credential files, reuse PIC1's client_id or bypass authorization.

The direct Responses Provider supplies actual MCP tools/list schemas as additional_tools/namespace function definitions through the official OpenAI Node SDK. Structured function_call items and stream events are dispatched by Agent Runtime through MCP Client.callTool; results return as function_call_output. This is not text-JSON simulation.

## 4. MCP SDK audit

Official repository: https://github.com/modelcontextprotocol/typescript-sdk

The inspected version is v2.5.0, split into:
- @modelcontextprotocol/client
- @modelcontextprotocol/server

Both declare Apache-2.0 and Node >=20. PIC2's Node 24 environment is compatible. MCP Host uses Client + StdioClientTransport to manage external servers, tools/list to obtain actual schemas and tools/call to execute them. Connection lifecycle, timeout, cancellation, catalog changes and server lifecycle remain PIC2 responsibilities.

## 5. Windows execution-security audit

Microsoft's Job Objects documentation confirms that a Job manages a process group as a unit, child processes inherit the Job by default, resource limits are available, and JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE terminates the Job. A Job Object is not a filesystem or network sandbox.

Microsoft's AppContainer and UpdateProcThreadAttribute documentation confirms that CreateAppContainerProfile, SECURITY_CAPABILITIES and PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES can create an AppContainer process and grant directory access through its SID. AppContainer is an OS isolation boundary, not a VM; it must not be described as equivalent to full virtual-machine isolation.

Selected PIC2 implementation direction:
1. A native Process Broker creates AppContainer processes with STARTUPINFOEX.
2. Place the process in a Job Object with kill-on-close, runtime and resource limits; disallow breakaway.
3. Grant the AppContainer SID ACL access only to authorized workspaces; grant only required read/execute access to runtime directories.
4. Disable network capabilities by default; attach internetClient or other capabilities only for approved network tasks.
5. MCP Servers receive a controlled environment allowlist and never inherit SIWC/API credentials.
6. Fail closed if AppContainer is unavailable or the process cannot be isolated correctly. Any lower-isolation mode must be disclosed and explicitly approved.

This design has not been validated in Windows CI or on the user's device. M2 must build a broker proof of concept and test directory escape, reparse points, process-tree termination, network capabilities and Git/Node/Python/.NET toolchain compatibility.

## 6. Audit conclusion

- PIC1 persistence, context, memory and desktop work are reusable references; its text-proposal channel is excluded from PIC2.
- PIC1's pinned SIWC DevKit does not support structured Tool Calling; the official direct SIWC Responses route supports additional_tools, making native ChatGPT Plus function calling feasible.
- PIC2 will implement the public OAuth client and use formal structured function_call/function_call_output round trips.
- MCP uses the official TypeScript SDK v2.5.0 with STDIO first.
- Windows process isolation uses AppContainer + Job Objects, pending M2 tests.
- M0 documentary/interface audit is complete; live SIWC login, live model tool calls, MCP end-to-end and OS sandbox tests remain unverified.

# PIC2 Progress — 简体中文

## 2026-12-15 — M0 技术审计与架构冻结

**状态：M0 文档审计完成；M1 已启动。**

### 已完成
- 检查 General-Projects 默认分支、根 README/AGENTS、PROJECT-MANAGEMENT 和新项目规则。
- 只读审计 PIC1 权威分支 feature/pic-chat-engine，确认其最新提交、README、AGENTS、ROADMAP、PROGRESS、LOCAL-AGENT、第三方许可、关键 Provider/Local Agent/Context/Memory/Database 源码、测试和 Windows CI 记录。
- 检查 PIC1 固定 SIWC DevKit commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a；确认上游 main 当前指向同一 commit。
- 确认 PIC1 DevKit 的 streamResponse 公共接口不暴露结构化工具字段。
- 根据 OpenAI 官方 SIWC Preview Limitations 和 Responses API 文档，确认直接 SIWC Responses 路线支持 additional_tools 输入项中的 function/custom tools；因此 Plus 原生结构化 Tool Calling 可行，无需文本 JSON 模拟、API Key 或未公开接口。
- 审计 MCP TypeScript SDK v2.5.0、STDIO Client/Server 包和 Windows Job Objects/AppContainer 文档。
- 冻结 PIC2 架构：SIWC direct Responses Provider + 独立 OpenAI API Provider + Mock Provider；Agent Runtime + MCP TypeScript SDK；AppContainer + Job Objects 安全方向。
- 从 General-Projects main 创建独立 Agent 分支，未修改 PIC1。

### 未完成 / 未验证
- 真实 SIWC OAuth 授权和 Plus function_call 端到端测试尚未执行。
- MCP SDK 的实际安装、STDIO 往返和 Agent 连续调用将在 M1 GitHub CI 验证。
- Windows AppContainer 原生 Broker 尚未实现；当前只是经官方 Win32 文档确认的设计方向。
- M1 代码、安装包和 CI 尚未验收。

### 下一步
1. 建立独立 Node.js 24 / npm 11 工作区、Electron 桌面壳和 Windows CI。
2. 实现 MCP Host、测试 MCP Server、Mock Provider 和结构化 Agent Runtime。
3. 通过 GitHub Actions 完成 M1 集成测试，再实现真实 SIWC/OpenAI Provider。

---

# PIC2 Progress — English

## 2026-12-15 — M0 technical audit and architecture freeze

**Status: M0 documentary audit complete; M1 started.**

### Completed
- Inspected the General-Projects default branch, root README/AGENTS, PROJECT-MANAGEMENT and new-project rules.
- Read-only audit of PIC1's authoritative feature/pic-chat-engine branch: latest commit, README, AGENTS, ROADMAP, PROGRESS, LOCAL-AGENT, third-party notices, key Provider/Local Agent/Context/Memory/Database source, tests and Windows CI record.
- Inspected PIC1's pinned SIWC DevKit commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a; upstream main currently points to the same commit.
- Confirmed PIC1 DevKit's public streamResponse interface does not expose structured tool fields.
- Official OpenAI SIWC Preview Limitations and Responses API documentation confirm that direct SIWC Responses supports function/custom tools through additional_tools input items. Native Plus structured Tool Calling is therefore feasible without text-JSON simulation, API keys or undocumented endpoints.
- Audited MCP TypeScript SDK v2.5.0, STDIO client/server packages and Microsoft Job Objects/AppContainer documentation.
- Froze PIC2 architecture: SIWC direct Responses Provider + independent OpenAI API Provider + Mock Provider; Agent Runtime + MCP TypeScript SDK; AppContainer + Job Objects security direction.
- Created an isolated Agent branch from General-Projects main; PIC1 was not modified.

### Not completed / not verified
- Live SIWC OAuth authorization and Plus function_call end-to-end tests have not run.
- MCP SDK installation, STDIO round trip and continuous Agent calls will be verified in M1 GitHub CI.
- The Windows AppContainer native broker is not implemented; this is a design direction based on official Win32 documentation.
- M1 code, installer and CI are not yet accepted.

### Next
1. Create an independent Node.js 24 / npm 11 workspace, Electron shell and Windows CI.
2. Implement MCP Host, test MCP Server, Mock Provider and structured Agent Runtime.
3. Pass M1 integration tests in GitHub Actions, then implement live SIWC/OpenAI Providers.


## 2026-12-15 — M1 基础架构首轮提交

**状态：代码已提交，GitHub Windows CI 待运行。**

- 建立 npm workspaces、Node 24 / TypeScript 6 工程配置和独立 Electron 桌面壳。
- 建立 Provider Adapter 契约；加入 SIWC additional_tools payload builder、OpenAI API 独立 Provider 和 Mock Provider。
- 使用 MCP TypeScript SDK v2.5.0 实现 STDIO MCP Host：Server 注册、启动/停止/重启、tools/list、tools/list_changed、tools/call、stderr 日志、超时和取消。
- 建立结构化 Agent Runtime：function_call 事件、Schema 校验、权限决策、审批回调、function_call_output 和循环上限。
- 建立 SQLite 初始表、FTS5 消息索引和 profile_id 查询隔离。
- 加入真实 STDIO 子进程测试 MCP Server、Agent 集成测试、数据库隔离测试和 SIWC payload 测试。
- 加入 Windows GitHub Actions；首次运行会生成并提交 package-lock.json，再执行安装、类型检查、测试和 Electron 构建。

**注意：** 本次代码尚未通过 CI；不能把 M1 标记为验收通过。真实 SIWC OAuth、真实 Plus 模型调用、Windows AppContainer Broker 和本机文件/命令工具仍未实现。

## 2026-12-15 — M1 first foundation commit

**Status: code committed; GitHub Windows CI pending.**

- Added npm workspaces, Node 24 / TypeScript 6 configuration and an independent Electron desktop shell.
- Added the Provider Adapter contract, SIWC additional_tools payload builder, separate OpenAI API Provider and Mock Provider.
- Implemented an MCP TypeScript SDK v2.5.0 STDIO Host: server registration, start/stop/restart, tools/list, tools/list_changed, tools/call, stderr logs, timeout and cancellation.
- Added a structured Agent Runtime: function_call events, schema validation, permission decisions, approval callback, function_call_output and loop limits.
- Added initial SQLite tables, FTS5 message indexing and profile_id query isolation.
- Added a real STDIO child-process test MCP Server, Agent integration test, database isolation tests and SIWC payload test.
- Added Windows GitHub Actions. The first run generates and commits package-lock.json before installation, type checking, tests and Electron build.

**Note:** This code has not passed CI yet; M1 is not accepted. Live SIWC OAuth, live Plus model calls, the Windows AppContainer Broker and local file/command tools remain unimplemented.

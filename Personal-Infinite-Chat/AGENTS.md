# Agent 指南 — 简体中文

## 接手顺序

先读仓库根 PROJECT-MANAGEMENT.md、根 AGENTS.md，再读项目 README.md、ROADMAP.md、PROGRESS.md、THIRD-PARTY-NOTICES.md、CLOUD-WORK-HANDOFF.md 和 LOCAL-AGENT.md。权威交付分支为 feature/pic-chat-engine。

## 已冻结目标

- 完整聊天原文永久保存；压缩不能删除或覆盖原文。
- 上下文自动压缩并在同一会话延续。
- 全历史可全文/语义/时间检索，记忆有来源、状态和修订历史。
- 每位使用者通过官方 SIWC 登录自己的 ChatGPT Plus；按设备、档案、账号、聊天和记忆隔离。禁止独立或备用模型通道。
- 同一用户可并发运行多个独立聊天。
- Local Agent 目标：模型可在用户明确授权的本地工作区内读取文件；写入、启动进程和 PowerShell 必须逐次确认。模型工具调用闭环仅在 Provider 明确支持时启用。
- A 本地 Windows 客户端优先；B Web/跨设备后续复用核心。
- 不要求无限调用，不做额度池、自动换号、绕限额或自动付费回退。

## 环境

Windows、Git、Node.js 24.23.0、npm 11。用户已有通用 Codex Cloud 环境供多个项目复用；不要创建 PIC 专用环境或擅自修改共享全局配置。首次安装运行 npm run setup；开发 npm run dev；检查 npm run typecheck；测试 npm test；构建 npm run build；打包 npm run package:win。CI 在 Windows runner 上执行，依赖必须由 package-lock 锁定并用 npm ci 安装。开始任务先保护未提交修改，再 fetch feature/pic-chat-engine 和开放 PR。

SIWC DevKit 由 scripts/bootstrap-siwc.mjs 检出固定 commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a 到被忽略的 vendor 目录。不要修改 vendor 源码；升级需审计差异、许可和测试，并同步更新 pin 与 notices。上游 Noncommercial 许可限制项目分发范围，参见 THIRD-PARTY-NOTICES.md。

## 安全与数据约束

- Electron renderer 必须保持 contextIsolation=true、nodeIntegration=false、sandbox 开启；只通过窄化、类型化 IPC 暴露功能。
- Local Agent 文件工具只允许授权工作区内的相对路径，阻止路径穿越、敏感凭证和 .git 读取；写文件、进程和 PowerShell 每次必须由主进程确认。子进程没有 OS 级沙箱，可能访问工作区外资源，确认提示必须披露。
- OAuth 凭证只能由可信本地进程管理，并使用操作系统保护的凭证加密实现；绝不写入 SQLite 业务表、日志、同步服务或 Git。
- 不收集密码或 Cookie；SIWC 仅走官方授权流程和官方公开接口。背景调用需用户明确同意。
- 不集中保管朋友的 Plus 凭证，不代表他人调用，不做订阅额度代理或共享。
- 数据按 local_profile_id、provider_account_id、conversation_id 约束；检索必须强制 profile scope。不能只靠 UI 隐藏其他档案。
- 同一对话的消息序号必须事务性分配；原始消息不因摘要或向量重建而丢失。
- memory item 必须有来源 message ID、状态、置信度/修订关系；新决策覆盖旧决策时保留旧版本并标记 superseded。
- 用户数据默认只保存在本机。导出、同步、分享、删除均需明确的用户动作和边界。

## 跨 Agent / Codex Cloud 交接规则（强制）

- 本项目当前权威开发分支为 `feature/pic-chat-engine`；本次 ChatGPT 文档更新通过独立分支和 PR 提交，不直接覆盖该分支。
- 开始工作先检查 `git status`、未提交 diff、当前分支和最近提交，再 fetch 远端并检查开放 PR。先保护现有工作，禁止用 `reset --hard`、`clean -fd` 或覆盖 checkout 清理 Cloud Work 工作区。
- ChatGPT 与 Codex Cloud 的任务工作区彼此隔离。其他 Agent 推送后，正在运行的 Cloud Work 不会自动获得提交；必须 fetch/pull，比较 SHA 和文件差异后再整合。
- 每个 Agent 使用自己的分支，所有变更通过 PR 合并；每个里程碑、暂停和交接均提交并 push，更新本文件及双语 PROGRESS.md。
- 复用用户现有的通用 Codex Cloud 环境，不创建 PIC 专用环境，不未经批准修改共享环境全局配置。
- 完整规则见仓库根目录 PROJECT-MANAGEMENT.md 第 4 节。


## Codex App Server 进阶本机 Agent（实验中）

- 本方向以官方 Codex App Server 替换当前文本提议式 Local Agent；Node.js 负责进程管理和 JSON-RPC Host，实际 Agent Runtime 由官方 App Server 提供。
- 固定 M0 版本：Codex `rust-v0.177.4`；技术方案、CI digest、协议和限制见 [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md)。
- 进程/JSON-RPC 适配骨架、协议测试和真实二进制 Windows probe 已通过 CI [49485777062](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485777062)；47 项离线测试、类型检查、Electron 构建、打包运行冒烟、安装包及安装/重装/卸载全部通过。尚未接入 PIC 聊天流程，也尚未把 SIWC access token 传入 App Server。
- 固定 SIWC DevKit 没有公开 access-token lease API。不得读取其私有加密存储格式、修改 vendor、把 token 放进 renderer/日志/argv，或切换 API Key。先完成安全 Token Broker 技术审计。
- 默认 App Server thread 必须使用 `workspace-write` + `on-request`；禁止默认 `danger-full-access`。账号/档案隔离、CODEX_HOME 隔离、token 刷新重启和 thread resume 均为后续验收项。
- 当前 PIC Local Agent 文本提议闭环继续保留，直到 Codex App Server 通过真实 Plus、权限、文件操作和编译任务验收。

## 当前实现边界

当前交付分支已包含 M0.2b/M0.2c、M1、M2 和 M3：持久化流式聊天、并发与数据管理、本机上下文压缩、长期记忆、Windows NSIS 安装/重装/卸载及本机数据库恢复。Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751) 全部通过，包括类型检查、29 项离线测试、Electron 构建、打包运行冒烟、NSIS 安装器构建及安装/重装/卸载验证；产物为 unpacked 189,015,222 bytes、installer 139,529,668 bytes。用户机器真实 Plus、多设备授权、跨版本升级和用户验收仍待完成。


Local Agent 通过聊天文本提议、逐次原生确认、可取消执行及审阅后提交结果。固定 SIWC DevKit 没有结构化工具事件。严禁修改 vendor 或绕过官方授权。见 LOCAL-AGENT.md。

测试要区分离线测试、Windows CI、真实账号授权、真实模型调用、用户验收。CI 通过不等于 OAuth 已验证或应用已被用户验收。每个阶段更新双语 PROGRESS。

---

# Agent Guide — English

## Handoff order

Read repository-root PROJECT-MANAGEMENT.md and AGENTS.md, then project README.md, ROADMAP.md, PROGRESS.md, THIRD-PARTY-NOTICES.md, CLOUD-WORK-HANDOFF.md and LOCAL-AGENT.md. The authoritative delivery branch is feature/pic-chat-engine.

## Frozen goals

- Preserve full raw chat history permanently; compaction must never delete or overwrite it.
- Automatically compact context and continue within the same conversation.
- Search all history using full-text, semantic and temporal retrieval; memories carry provenance, state and revision history.
- Users authorize their own ChatGPT Plus account through official SIWC. Devices, profiles, accounts, chats and memories are isolated. No separate or fallback model channel.
- Multiple independent chats may run concurrently for one user.
- Local Agent goal: the model may read files in user-authorized local workspaces; writes, process launches and PowerShell require per-call approval. Enable model tool calling only for Providers that explicitly support it.
- A local Windows client first; B web/cross-device later reuses the core.
- No unlimited-inference requirement, quota pools, account rotation, limit evasion or automatic paid fallback.

## Environment

Windows, Git, Node.js 24.23.0 and npm 11. The user's existing general-purpose Codex Cloud environment is shared across projects; do not create a PIC-only environment or change shared global configuration without approval. First-time setup: npm run setup; development: npm run dev; type check: npm run typecheck; tests: npm test; build: npm run build; package: npm run package:win. CI runs on a Windows runner. Dependencies must be pinned by package-lock and installed with npm ci. Preserve uncommitted work before fetching feature/pic-chat-engine and open PRs.

scripts/bootstrap-siwc.mjs checks out the pinned SIWC DevKit commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a into the ignored vendor directory. Do not edit vendor source. Upgrades require diff, license and test review plus synchronized pin/notices. The upstream Noncommercial license constrains distribution; see THIRD-PARTY-NOTICES.md.

## Security and data constraints

- Keep Electron renderer contextIsolation=true, nodeIntegration=false and sandbox enabled; expose only narrow, typed IPC.
- Local Agent file tools accept only relative paths inside authorized workspaces and block traversal, credential-like files and .git. Every file write, process launch and PowerShell run requires main-process approval. Child processes are not OS-sandboxed and may access resources outside the workspace; approval prompts must disclose this.
- OAuth credentials belong only in the trusted local process with OS-protected credential encryption; never store them in business SQLite tables, logs, sync services or Git.
- Do not collect passwords or cookies. SIWC uses only the official authorization flow and public APIs. Background inference requires explicit user consent.
- Never centrally store friends' Plus credentials, call on their behalf, proxy subscription quotas or pool usage.
- Enforce data scope by local_profile_id, provider_account_id and conversation_id; every retrieval must require profile scope. UI hiding alone is not isolation.
- Allocate per-conversation message sequence numbers transactionally; summaries and vector rebuilds must not destroy raw messages.
- Every memory item needs source message IDs, state, confidence/revision relations. When a new decision supersedes an old one, retain the old version and mark it superseded.
- Keep user data local by default. Export, sync, sharing and deletion require explicit user actions and boundaries.

## Cross-Agent / Codex Cloud handoff rules (mandatory)

- The current authoritative development branch is `feature/pic-chat-engine`. ChatGPT documentation updates are submitted through an isolated branch and PR; do not overwrite the delivery branch directly.
- Before work, inspect `git status`, uncommitted diffs, current branch and recent commits; then fetch remote refs and inspect open PRs. Preserve existing work first. Never clean a Cloud Work workspace with `reset --hard`, `clean -fd` or an overwriting checkout.
- ChatGPT and Codex Cloud task workspaces are isolated. A running Cloud Work task does not automatically receive commits pushed by another Agent; fetch/pull, compare SHAs and file diffs, then integrate.
- Each Agent uses its own branch and merges through a PR. Commit and push every milestone, pause and handoff; update this file and bilingual PROGRESS.md.
- Reuse the user's existing general-purpose Codex Cloud environment. Do not create a PIC-only environment or modify shared global configuration without approval.
- See Section 4 of the repository-root PROJECT-MANAGEMENT.md for the full policy.


## Codex App Server advanced local Agent (experimental)

- This track evaluates the official Codex App Server as a replacement for the current text-proposal Local Agent. Node.js is the process manager/JSON-RPC host; the official App Server supplies the Agent runtime.
- M0 is pinned to Codex `rust-v0.177.4`. See [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md) for the protocol, CI digest, constraints and handoff.
- The process/JSON-RPC adapter, protocol tests and real Windows binary probe passed CI [49485777062](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485777062), including 47 offline tests, type checking, Electron build, packaged smoke, installer and install/reinstall/uninstall. It is not connected to PIC chat, and PIC's SIWC access token is not yet passed to App Server.
- The pinned SIWC DevKit has no public access-token lease API. Do not parse its private encrypted store, edit vendor source, expose tokens in renderer/logs/argv or switch to API keys. Audit a secure Token Broker first.
- Default App Server threads must use `workspace-write` + `on-request`; never default to `danger-full-access`. Account/profile isolation, isolated CODEX_HOME, token-refresh restart and thread resume remain acceptance items.
- Keep the current PIC text-proposal Local Agent as fallback until real Plus, approvals, file operations and build tasks pass on the user's Windows machine.

## Current implementation boundary

Provider HTTP requests in the Electron main process use Chromium `net.fetch` through the default Session in system-proxy mode. This is required for Windows system proxy, PAC/WPAD and authenticated proxy compatibility; do not replace it with unconfigured Node global fetch or modify the pinned SIWC vendor source. PR [#7](https://github.com/luckierboria-coder/General-Projects/pull/7) passes Windows CI [49467904387](https://github.com/luckierboria-coder/General-Projects/actions/runs/49467904387), including type checking, offline tests, packaged smoke, NSIS build and install/reinstall/uninstall. Live OAuth remains pending.

The current delivery branch contains M0.2b/M0.2c, M1, M2 and M3: persistent streamed chat, concurrency/data management, local context compaction, long-term memory, Windows NSIS install/reinstall/uninstall and local database recovery. Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751) passed all steps, including type checking, 29 offline tests, Electron build, packaged runtime smoke test, NSIS installer build and install/reinstall/uninstall validation. Artifacts: unpacked 189,015,222 bytes; installer 139,529,668 bytes. Live Plus tests, multi-device authorization, cross-version upgrades on the user's machines and user acceptance remain pending.


Local Agent uses chat text proposals, per-call native confirmation, cancellable execution and reviewed result submission. The pinned SIWC DevKit has no structured tool events. Preserve vendor source and official authorization. See LOCAL-AGENT.md.

Distinguish offline tests, Windows CI, live account authorization, real model calls and user acceptance. CI success does not prove OAuth works or that the user has accepted the app. Update bilingual PROGRESS at every phase.

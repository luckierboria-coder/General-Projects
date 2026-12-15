# Agent 指南 — 简体中文

## 接手顺序

先读仓库根 PROJECT-MANAGEMENT.md、根 AGENTS.md，再读本项目 README.md、ROADMAP.md、PROGRESS.md、THIRD-PARTY-NOTICES.md。当前活动开发分支为 feature/pic-m0-foundation；未合并前不要把它描述为 main 已发布。

## 已冻结目标

- 完整聊天原文永久保存；压缩不能删除或覆盖原文。
- 上下文自动压缩并在同一会话延续。
- 全历史可全文/语义/时间检索，记忆有来源、状态和修订历史。
- 每位使用者使用自己的 Plus OAuth 或 API Key；账号、档案、聊天与记忆隔离。
- 同一用户可并发运行多个独立聊天。
- Local Agent 是本机受控工具执行层；工作区必须由用户显式授权，写入/进程/PowerShell 每次确认，默认不授权任何目录。
- A 本地 Windows 客户端优先；B Web/跨设备后续复用核心。
- 不要求无限调用，不做额度池、自动换号、绕限额或自动付费回退。

## 环境

Windows、Git、Node.js 24.23.0、npm 11。首次安装运行 npm run setup；开发 npm run dev；检查 npm run typecheck；测试 npm test；构建 npm run build；打包 npm run package:win。CI 在 Windows runner 上执行，依赖必须由 package-lock 锁定并用 npm ci 安装。

SIWC DevKit 由 scripts/bootstrap-siwc.mjs 检出固定 commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a 到被忽略的 vendor 目录。不要修改 vendor 源码；升级需审计差异、许可和测试，并同步更新 pin 与 notices。上游 Noncommercial 许可限制项目分发范围，参见 THIRD-PARTY-NOTICES.md。

## 安全与数据约束

- Electron renderer 必须保持 contextIsolation=true、nodeIntegration=false、sandbox 开启；只通过窄化、类型化 IPC 暴露功能。
- Local Agent 文件工具只接受用户授权工作区内的相对路径；拒绝路径穿越和凭证文件读取。写文件、启动子进程及 PowerShell 每次必须由主进程弹出确认。子进程没有 OS 级沙箱，不得宣称工作区限制能隔离子进程。
- OAuth 凭证只能由可信本地进程管理，并使用操作系统保护的凭证加密实现；绝不写入 SQLite 业务表、日志、同步服务或 Git。API Key 只允许通过受信任的密码输入控件短暂进入 renderer，提交后立即清空并经本地 IPC 交给主进程加密；不得进入 localStorage、持久 renderer 状态、日志或 SQLite。
- 不收集密码或 Cookie；SIWC 仅走官方授权流程和官方公开接口。背景调用需用户明确同意。
- 不集中保管朋友的 Plus 凭证，不代表他人调用，不做订阅额度代理或共享。
- 数据按 local_profile_id、provider_account_id、conversation_id 约束；检索必须强制 profile scope。不能只靠 UI 隐藏其他档案。
- 同一对话的消息序号必须事务性分配；原始消息不因摘要或向量重建而丢失。
- memory item 必须有来源 message ID、状态、置信度/修订关系；新决策覆盖旧决策时保留旧版本并标记 superseded。
- 用户数据默认只保存在本机。导出、同步、分享、删除均需明确的用户动作和边界。

## 当前实现边界

schema v1 已建 local_profiles、provider_accounts、conversations、messages、conversation_summaries、memory_items、memory_sources、settings 和 messages_fts。provider_accounts 不含 token/secret 字段。默认本地档案在启动时创建。M0.1a 已通过 Windows CI，真实 Plus 账号验证待用户实测。M0.1b 已通过 Windows CI：独立 OpenAI API Key Vault、Windows DPAPI 加密、官方 SDK Models API 验证/模型发现及 Responses 流式测试全部通过；真实 API Key 验证仍待用户实测。API Key 仅短暂经过密码输入框和本地 IPC，立即清空，不进 SQLite、日志或 localStorage；SQLite 只存元数据。完整聊天界面、上下文压缩和长期记忆检索尚未完成。

测试要区分离线测试、Windows CI、真实账号授权、真实模型调用、用户验收。CI 通过不等于 OAuth 已验证或应用已被用户验收。每个阶段更新双语 PROGRESS。

---

# Agent Guide — English

## Handoff order

Read repository-root PROJECT-MANAGEMENT.md and AGENTS.md, then this project's README.md, ROADMAP.md, PROGRESS.md and THIRD-PARTY-NOTICES.md. The active development branch is feature/pic-m0-foundation; do not describe it as merged or released on main before that happens.

## Frozen goals

- Preserve full raw chat history permanently; compaction must never delete or overwrite it.
- Automatically compact context and continue within the same conversation.
- Search all history using full-text, semantic and temporal retrieval; memories carry provenance, state and revision history.
- Each user uses their own Plus OAuth or API key; profiles, accounts, chats and memories are isolated.
- Multiple independent chats may run concurrently for one user.
- Local Agent is the controlled local tool-execution layer. Users must explicitly authorize workspaces; writes, process launches and PowerShell require per-call approval; no workspace is authorized by default.
- A local Windows client first; B web/cross-device later reuses the core.
- No unlimited-inference requirement, quota pools, account rotation, limit evasion or automatic paid fallback.

## Environment

Windows, Git, Node.js 24.23.0 and npm 11. First-time setup: npm run setup; development: npm run dev; type check: npm run typecheck; tests: npm test; build: npm run build; package: npm run package:win. CI runs on a Windows runner. Dependencies must be pinned by package-lock and installed with npm ci.

scripts/bootstrap-siwc.mjs checks out the pinned SIWC DevKit commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a into the ignored vendor directory. Do not edit vendor source. Upgrades require diff, license and test review plus synchronized pin/notices. The upstream Noncommercial license constrains distribution; see THIRD-PARTY-NOTICES.md.

## Security and data constraints

- Keep Electron renderer contextIsolation=true, nodeIntegration=false and sandbox enabled; expose only narrow, typed IPC.
- Local Agent file tools accept only relative paths inside user-authorized workspaces and block traversal and credential-like files. The main process must request approval for every write, child-process launch and PowerShell run. Child processes are not OS-sandboxed; never claim workspace restrictions isolate them.
- OAuth credentials belong only in the trusted local process with OS-protected credential encryption; never store them in business SQLite tables, logs, sync services or Git. An API key may pass transiently through a trusted password input in the renderer, but must be cleared immediately after submission and sent to the main process over local IPC for encryption; never place it in localStorage, persistent renderer state, logs or SQLite.
- Do not collect passwords or cookies. SIWC uses only the official authorization flow and public APIs. Background inference requires explicit user consent.
- Never centrally store friends' Plus credentials, call on their behalf, proxy subscription quotas or pool usage.
- Enforce data scope by local_profile_id, provider_account_id and conversation_id; every retrieval must require profile scope. UI hiding alone is not isolation.
- Allocate per-conversation message sequence numbers transactionally; summaries and vector rebuilds must not destroy raw messages.
- Every memory item needs source message IDs, state, confidence/revision relations. When a new decision supersedes an old one, retain the old version and mark it superseded.
- Keep user data local by default. Export, sync, sharing and deletion require explicit user actions and boundaries.

## Current implementation boundary

Schema v1 includes local_profiles, provider_accounts, conversations, messages, conversation_summaries, memory_items, memory_sources, settings and messages_fts. provider_accounts has no token/secret fields. A default local profile is created at startup. M0.1a passed Windows CI; live Plus account validation awaits user testing. M0.1b passed Windows CI: the separate OpenAI API Key Vault, Windows DPAPI encryption, official SDK Models API verification/model discovery and Responses streaming tests all passed; live API-key validation remains a user test. An API key passes transiently through a password input and local IPC, is immediately cleared, and never enters SQLite, logs or localStorage; SQLite stores metadata only. Full chat UI, context compaction and long-term memory retrieval remain incomplete.

Distinguish offline tests, Windows CI, live account authorization, real model calls and user acceptance. CI success does not prove OAuth works or that the user has accepted the app. Update bilingual PROGRESS at every phase.

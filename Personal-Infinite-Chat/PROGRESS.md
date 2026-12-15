# 进度 — 简体中文

## 2026-12-15 — Codex App Server M0.1 最新检查点与交接

- 当前分支：`agent/chatgpt/pic-codex-app-server-20261215`；当前 head：`05dff2c76a9f9daf888300218729a8b587c6b4bb`。
- Draft PR：[PR #8](https://github.com/luckierboria-coder/General-Projects/pull/8)，目标分支为 [PR #7](https://github.com/luckierboria-coder/General-Projects/pull/7) 的系统代理修复分支；PR #7 仍未合并到 `feature/pic-chat-engine`。PR #8 与其 base 当前 mergeable/clean。合并顺序必须先处理 PR #7，再将 PR #8 retarget 到权威交付分支，避免重复或丢失系统代理修复。
- 最新 Windows CI：[49486844490](https://github.com/luckierboria-coder/General-Projects/actions/runs/49486844490) 全部通过：依赖安装、类型检查、离线测试、Codex App Server 固定版本下载及 SHA-256、真实二进制 JSON-RPC initialize（无推理）、Electron 构建、打包冒烟、NSIS 安装包、安装/重装/卸载。该 CI 不代表真实 OAuth、模型推理或文件/命令任务已验收。
- M0.1 交付的是 Codex App Server Node.js 子进程管理器、JSON-RPC 通信、协议测试和真实二进制启动探针。尚未接入 PIC 正式聊天 UI，尚未安全桥接 PIC SIWC access token。
- 下一步先做 M0.2 Token Broker 可行性审计；当前 SIWC DevKit 没有公开 token lease API。严禁读取私有凭证存储、修改 vendor、将 token 暴露到 renderer/日志/argv/CI，或未经批准另建 OAuth 账号连接。
- 官方依据：[Codex App Server SIWC 接入](https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server)、[SIWC Preview Limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)、[Codex App Server Protocol](https://learn.chatgpt.com/docs/app-server)。该集成仍使用 ChatGPT Plan 的 Responses 推理和相应使用额度，不会把 SIWC 请求变成原生 ChatGPT Desktop Instant，也不承诺免除共享额度。
- 详细实现和后续验收见 [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md)；其他 Agent 必须先阅读本项目 AGENTS.md、CLOUD-WORK-HANDOFF.md、PROGRESS.md，再检查 GitHub 实际 PR/CI 状态。

## 2026-12-15 — Codex App Server 进阶本机 Agent M0.1

- 按用户批准开始将官方 Codex App Server 作为 PIC 本机 Agent Runtime；PIC UI、SQLite 历史、上下文/记忆引擎继续保留。Node.js 作为进程管理与 JSON-RPC Host，不重写 Codex Agent。
- 官方路线已核实：SIWC OAuth access token 通过子进程环境变量 `ACCESS_TOKEN` 传递，使用 `openai_chatgpt_plan` Responses provider；stdio JSON-RPC 顺序为 initialize/initialized/thread/start/turn/start。token 续期需要 Host 重启 App Server 并 resume thread。
- 固定 Codex 稳定版 `rust-v0.177.4`。新增 `src/main/codex-app-server-process.ts`、协议单元测试、真实二进制 probe 脚本，以及 Windows CI 下载、SHA-256 校验和 initialize 探针。
- **Windows CI 已通过：** [49485777062](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485777062) 全部成功：类型检查、47 项离线测试、下载并验证 Codex App Server 0.177.4 SHA-256、真实二进制 JSON-RPC initialize、Electron 构建、打包启动冒烟、NSIS 安装包及安装/重装/卸载。产物：unpacked 189,023,995 bytes；installer 139,537,510 bytes。probe 使用合成无效 token，只初始化、不推理。首轮 [49485359776](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485359776) 因 `.mjs` 探针误写 TypeScript 类型断言失败，已在代码修复提交 `c5ea7df4e22ddc6d07ecb1087fb3282aed04836e` 修复并由本轮完整复测通过。
- **关键阻塞：** 当前固定 SIWC DevKit 的公开 `ChatGPTClient` 不提供 access-token lease/callback；token 在内部闭包和 DPAPI 加密存储中。当前尚未把 PIC SIWC token 传给 App Server，也未集成聊天 UI。不得解析私有存储格式、修改 vendor 或使用 API Key 作为捷径。
- 下一步：先完成安全 Token Broker 技术方案，再进行真实 Plus OAuth、thread/turn、审批、文件读写、PowerShell 和编译实测。现有文本提议 Local Agent 暂时保留。
- 详细交接：[CODEX-APP-SERVER.md](CODEX-APP-SERVER.md)。


## 2026-12-15 — SIWC 系统代理网络修复

- 用户实测登录失败且系统浏览器未打开。代码审计确认 SIWC 会先请求 OpenID 配置，再调用浏览器；因此该现象发生在浏览器启动之前，不能归因于默认浏览器启动失败。
- Electron 主进程原先使用 Node.js 全局 fetch，未配置环境代理；在 Windows 仅通过系统代理联网的环境中，可能无法访问 auth.openai.com。改用 Electron Chromium net.fetch，并在应用 ready 后显式设置默认 Session 为 system proxy，支持系统代理、PAC/WPAD 与代理认证。未修改固定版本 SIWC DevKit。
- IPC 仅保留经过格式校验的 HTTP 状态码和 Request ID，不传递服务器响应正文、Token 或其他原始异常内容。新增网络传输与脱敏诊断测试。
- Windows CI [49467904387](https://github.com/luckierboria-coder/General-Projects/actions/runs/49467904387) 全部通过：类型检查、离线测试、Electron 构建、打包运行冒烟、NSIS 安装包，以及安装/重装/卸载验证。产物：unpacked 189,023,995 bytes；installer 139,537,493 bytes。真实 ChatGPT OAuth 与用户机器代理实测仍待完成。

# Progress — English

## 2026-12-15 — Codex App Server M0.1 latest checkpoint and handoff

- Branch: `agent/chatgpt/pic-codex-app-server-20261215`; current head: `05dff2c76a9f9daf888300218729a8b587c6b4bb`.
- Draft [PR #8](https://github.com/luckierboria-coder/General-Projects/pull/8) is stacked on the system-proxy branch of [PR #7](https://github.com/luckierboria-coder/General-Projects/pull/7). PR #7 is not yet merged into `feature/pic-chat-engine`. PR #8 currently reports mergeable/clean against its base. Resolve PR #7 first, then retarget PR #8 to the authoritative delivery branch without duplicating or dropping the proxy fix.
- Latest Windows CI [49486844490](https://github.com/luckierboria-coder/General-Projects/actions/runs/49486844490) passed dependency installation, typecheck, offline tests, pinned App Server download and SHA-256 verification, real-binary JSON-RPC initialize (no inference), Electron build, packaged smoke, NSIS installer, and install/reinstall/uninstall. This does not validate live OAuth, model inference, or file/command tasks.
- M0.1 delivers the Node.js Codex App Server process manager, JSON-RPC transport, protocol tests and real-binary startup probe. It is not connected to PIC's production chat UI and does not yet bridge PIC's SIWC access token.
- Next: M0.2 Token Broker feasibility audit. The pinned SIWC DevKit has no public token-lease API. Never inspect private credential storage, modify vendor, expose tokens in renderer/logs/argv/CI, or create a separate OAuth connection without approval.
- Official references: [Codex App Server SIWC integration](https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server), [SIWC Preview Limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations), [Codex App Server Protocol](https://learn.chatgpt.com/docs/app-server). This integration still uses ChatGPT Plan Responses inference and its applicable usage limits; it does not become native ChatGPT Desktop Instant and does not promise exemption from shared limits.
- See [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md). Successor agents must read project AGENTS.md, CLOUD-WORK-HANDOFF.md and PROGRESS.md, then verify live PR/CI state.

## 2026-12-15 — Codex App Server advanced local Agent M0.1

- Started the user-approved evaluation of official Codex App Server as PIC's local Agent Runtime. PIC UI, SQLite history and context/memory engines remain; Node.js is the process manager and JSON-RPC host, not a reimplementation of Codex.
- Verified the official route: pass the SIWC OAuth access token to the child process via `ACCESS_TOKEN`, configure the `openai_chatgpt_plan` Responses provider, and use stdio JSON-RPC initialize/initialized/thread/start/turn/start. Token renewal requires the host to restart App Server and resume the thread.
- Pinned stable Codex `rust-v0.177.4`. Added `src/main/codex-app-server-process.ts`, protocol unit tests, a real-binary probe script, and Windows CI download/SHA-256/initialize probe steps.
- **Windows CI passed:** [49485777062](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485777062) succeeded end-to-end: type check, 47 offline tests, Codex App Server 0.177.4 download/SHA-256 verification, real-binary JSON-RPC initialize, Electron build, packaged smoke, NSIS installer and install/reinstall/uninstall. Artifacts: unpacked 189,023,995 bytes; installer 139,537,510 bytes. The probe uses a synthetic invalid token and performs initialization only, with no inference. The first run [49485359776](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485359776) exposed a TypeScript assertion mistakenly placed in the `.mjs` probe; code fix `c5ea7df4e22ddc6d07ecb1087fb3282aed04836e` corrected it and the full rerun passed.
- **Main blocker:** the pinned SIWC DevKit public `ChatGPTClient` exposes no access-token lease/callback. The token remains inside a private closure and DPAPI-encrypted store. PIC's SIWC token is not yet passed to App Server, and chat UI integration is not implemented. Do not parse private storage, edit vendor source or use API keys as a shortcut.
- Next: design a secure Token Broker, then test live Plus OAuth, thread/turn, approvals, file read/write, PowerShell and builds. Keep the current text-proposal Local Agent for now.
- Handoff details: [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md).


## 2026-12-15 — SIWC system-proxy transport fix

- The reported sign-in failure occurs before the system browser opens. Source inspection confirms SIWC fetches OpenID discovery metadata before invoking the browser launcher.
- The Electron main process previously used Node.js global fetch without configuring environment-proxy support. This can fail on Windows systems that require the OS proxy. The app now uses Electron Chromium net.fetch and explicitly selects the default Session's system proxy after app readiness, covering system proxy, PAC/WPAD and authenticated proxy configurations. The pinned SIWC DevKit remains unchanged.
- IPC preserves only validated HTTP status codes and Request IDs. It never forwards response bodies, tokens or raw exception messages. Added network-transport and sanitized-diagnostics tests.
- Windows CI [49467904387](https://github.com/luckierboria-coder/General-Projects/actions/runs/49467904387) passed type checking, offline tests, Electron build, packaged runtime smoke test, NSIS installer build and install/reinstall/uninstall validation. Artifacts: unpacked 189,023,995 bytes; installer 139,537,493 bytes. Live ChatGPT OAuth and proxy verification on the user's machine remain pending.

## 0.2.1 — 登录提示与浏览器备用入口

- 登录按钮会提示缺少同意勾选，在同一区域显示 OpenAI 配置、浏览器启动和回调错误。授权链接生成后可主动复制到本机浏览器。采用原 SIWC 授权及本机回调，未修改 DevKit。Cloud 类型检查和构建通过，38 项测试通过、1 项 Windows 专用测试跳过。真实账号仍需要用户本人授权。

## Web 客户端范围调整

- 暂缓 B 阶段 Web 客户端开发，保留在 ROADMAP.md，恢复时间未定。当前继续聚焦 Windows 桌面端。此项为文档变更。

## 本轮 — Plus 专用 Local Agent 集成

- 基于 `cb293e5d4c601de9c9d97a84b92c3f94ec971377`，从 [PR #1](https://github.com/luckierboria-coder/General-Projects/pull/1) 移植执行基础层，与当前持久化聊天、上下文与记忆引擎集成。
- PIC 模型调用仅依赖官方 SIWC。移除独立 API Key 通道和界面，同时保留旧聊天原文。固定 DevKit 未提供结构化工具字段；实作文本提议、逐次确认、本机结果展示及审阅后提交。实时账号验收待做。
- 独立设备的数据使用 Windows 非漫游目录。升级经确认后复制旧聊天和 SIWC 存储，原文件保留。旧通道密钥不迁移。Cloud Linux 类型检查与 Electron 构建通过，35 项测试通过，1 项 Windows 专用测试跳过。首轮 [Windows CI 49456246394](https://github.com/luckierboria-coder/General-Projects/actions/runs/49456246394) 的 PowerShell 实测超时。调整 Windows 环境与脚本传参后，PR [#4](https://github.com/luckierboria-coder/General-Projects/pull/4) 的 [Windows CI 49456609378](https://github.com/luckierboria-coder/General-Projects/actions/runs/49456609378) 在 `48bf37e8aa50191ea1e2ba7e3099512d49640856` 通过，覆盖 36 项测试、打包后的离线提议闭环，以及安装、重装和卸载。随后补充工作区相对可执行文件路径及越界检查，Cloud Linux 复测通过。


## 2026-12-15 — 跨 Agent 持久化与 Local Agent 交接状态

- 当前权威交付分支：`feature/pic-chat-engine`，基准 head `3648f89bf7b34265a6814aca1a19b12a4d8cfe8b`。所有新 Agent 必须先保护 Cloud Work 工作区的未提交修改，再 fetch 远端；不得 reset/clean 覆盖已有工作。
- Local Agent 基础实现已推送至 `agent/chatgpt/pic-local-agent-20261215`，commit `c5a5c1d01c3817b3bffd02140112ca841eeb0bc8`；来源分支 Windows CI [49449693291](https://github.com/luckierboria-coder/General-Projects/actions/runs/49449693291) 全部通过。
- PR [#1](https://github.com/luckierboria-coder/General-Projects/pull/1) 目标为 `feature/pic-chat-engine`，GitHub 报告 `mergeable=false / dirty`。尚未合并，不能把 Local Agent 说成当前交付分支已具备。
- 冲突主要涉及 AGENTS/README/ROADMAP/PROGRESS、package.json、主进程 index.ts、preload、shared API 和 App.tsx。Cloud Work 需在自己的分支逐项移植并保留 M0.2b–M3 现有功能；不得盲目合并、强推或重置。
- 本轮新增跨 Agent / Codex Cloud 交接规范：所有项目状态变更必须提交 GitHub；每个 Agent 使用独立分支与 PR；Cloud Work 任务不会自动同步其他 Agent 的推送；用户现有 Codex Cloud 环境为多项目共用，不另建 PIC 专用环境。
- 根目录统一管理规范已通过 PR [#2](https://github.com/luckierboria-coder/General-Projects/pull/2) 合并到 main，merge commit `955538ef872615f67c9f316f9f8437e99b8a6659`。本项目交接文档和状态修订由 PR [#3](https://github.com/luckierboria-coder/General-Projects/pull/3) 提交。
- 模型自动 tool-call 循环尚未实现。此条为历史交接记录；后续架构决策和工具接入方式以最新条目为准。

## 2026-12-15 — M3 Windows 安装与本机恢复

- 版本更新为 0.2.0。Windows CI 增加 NSIS 安装包，以及解包、安装、重装、卸载与数据探针检查。签名、跨版本在用户机器升级和真实账号验收仍待完成。
- 聊天历史按页加载，模型构建读取有界的近期消息，压缩增量扫描历史。本机 SQLite 快照可恢复聊天、摘要、记忆及设置，保留恢复前数据库，凭证文件继续独立保存。
- Cloud Linux 类型检查、29 项离线测试及 Electron 构建通过。运行时依赖审计报告 0 条已知漏洞。Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751) 全部通过，安装、重装和卸载验证成功。
- B 受 A 阶段真实账号和用户验收约束。多设备方案明确为同一用户分别授权，客户端历史保持独立。

## 2026-12-15 — M2 本机长期记忆

- schema v2 增加记忆索引与账号约束。用户可从消息保存记忆，启用本机标签提取，按时间与相关性搜索、查看来源、修订及删除。旧版本标记 superseded，保留来源。
- 记忆检索使用 FTS5、轻量双语概念和字词相似度。标签提取和共享默认关闭，跨聊天检索按设备、账号和项目控制。语义覆盖限于本地实现，不调用远程 Embedding。
- Cloud Linux 类型检查及 28 项离线测试通过，覆盖同义检索、版本修订、来源追溯、撤销共享与账号隔离。[Windows CI 49446903823](https://github.com/luckierboria-coder/General-Projects/actions/runs/49446903823) 已通过；真实账号待验证。

## 2026-12-15 — M1 本机上下文引擎

- 采用本机 BPE 分词、模型预算、输出预留、近期完整对话、按聊天检索及分版本本机提取摘要。摘要保留来源序号和摘要输入摘要值，完整聊天原文仍在原表。
- 估算保留服务端格式余量，未知模型使用保守预算。OpenAI API 通道传递输出上限；当前 SIWC 接口只允许本机预留预算。系统不会单独调用模型压缩。
- Cloud Linux 类型检查及 26 项离线测试通过。长对话回归覆盖 162 条消息、多次压缩、旧消息取回和聊天隔离。[Windows CI 49446320738](https://github.com/luckierboria-coder/General-Projects/actions/runs/49446320738) 已通过；真实长聊天待验收。

## 2026-12-15 — M0.2c 并发与聊天数据管理

- 并发限制可在设置中配置，每个聊天有自己的取消信号；同账号同时最多运行三个生成任务。
- 增加归档、回收站、聊天导出、聊天记录 JSON 备份与事务性导入恢复，以及 SQLite、外键、消息顺序和索引完整性检查。导入保存到独立归档副本，凭证与账号绑定不进入备份。
- Cloud Linux 类型检查及 24 项离线测试通过。其中一项在两个独立设备数据库中使用同一模拟账号，验证一台设备的消息不会出现在另一台设备，除非显式导入归档副本。[Windows CI 49445846705](https://github.com/luckierboria-coder/General-Projects/actions/runs/49445846705) 已通过；真实双设备 OAuth 待验证。

## 2026-12-15 — M0.2b 持久化流式聊天

- 从权威分支创建 `feature/pic-chat-engine`。文档对齐提交 `44fb35312bca2c6214ae9e2cb659a02ff6f20af1` 通过 [Windows CI 49444634438](https://github.com/luckierboria-coder/General-Projects/actions/runs/49444634438)。
- 聊天绑定账号。用户从该账号目录选择模型。发送时事务性创建用户消息和待生成回复，输出逐段保存。支持独立停止、恢复已保存内容和重试最后一次失败或已停止的回复。OpenAI API 聊天每次发送需确认计费。
- ChatGPT Plus 使用固定版本 SIWC 的当前已选授权。切换选中授权前需结束该通道的生成。API 通道按聊天绑定的密钥档案请求。
- Cloud Linux 下类型检查、22 项离线测试和 Electron 构建通过。[Windows CI 49445247266](https://github.com/luckierboria-coder/General-Projects/actions/runs/49445247266) 在 `b2729ac6a27638e0756fe0de69132bb5dcc9fd8e` 通过，包含 Windows 打包版的离线聊天 IPC 和持久化冒烟。真实账号验收待做。
- B 阶段的多设备验收要求为同一用户在多台自有设备上分别完成官方 ChatGPT 授权。详细步骤见 README。

## 2026-12-15 — M0.2a 持久化聊天工作区

基准 commit `91e0f205d915549b676290e1b698324b89a1b744` 支持账号绑定、新建、打开、重命名、归档和全文历史搜索。启动时将遗留 pending/streaming 消息标记为 interrupted，保留已存内容。聊天输入框尚未启用。

[Windows CI 49261212047](https://github.com/luckierboria-coder/General-Projects/actions/runs/49261212047) 通过类型检查、离线回归、Windows 打包和无网络打包运行冒烟。真实账号和用户机器验收待做。下一阶段是 M0.2b。

## 2026-12-14 — M0.1b API Key 通道（Windows CI 全部通过）

- 新增 OpenAI 官方 JavaScript SDK 7.74.0 的直接依赖，使用官方 Models API 验证 API Key 和发现模型，使用 Responses API SSE 流式测试。
- 新增独立 API Key Vault：密钥经 Windows safeStorage/DPAPI 加密，独立文件原子写入；SQLite 只存 provider_accounts 元数据及末四位。renderer 仅在密码输入框中短暂接收密钥，发送 IPC 后立即清空；不使用 localStorage、不写日志。
- 支持多个 API Key 档案、添加前验证、选择、删除、模型发现、明确点击后执行有计费的测试请求、取消请求和账单用量入口。
- API Key 归属 OpenAI API 组织，API 用量与 ChatGPT Plus 订阅独立计费；添加密钥时只请求模型目录，不发起生成请求。
- 新增 vault 加密静态测试、坏文件/重复密钥/无效密钥测试、API 认证失败不落盘、SQLite 元数据不含密钥、模型目录隔离和流式响应测试。
- CI：[49258139953](https://github.com/luckierboria-coder/General-Projects/actions/runs/49258139953) 全部通过：依赖安装、类型检查、15 项离线回归测试、Electron 构建、better-sqlite3 原生模块重建、Windows 打包及打包后 DPAPI/IPC/数据库启动冒烟测试。Windows artifact 178,715,267 bytes，SHA-256 d8cfc4831213d7f7d352cdbd5ee9e28dc490934d3da56186aa831a80e1414a91。
- CI 过程中修复 Node 24 strip-only 对 parameter properties 的限制，以及测试运行时 .js/.ts 源码模块解析差异；最终 CI 在 commit 2fc8981f53a552ecb6202b1243a65fa2a47425ec 通过。
- 尚未完成：真实 API Key 端到端验证；SIWC Plus 真实登录；完整多聊天 UI、持久化消息、上下文压缩和记忆检索。

## 2026-12-14 — M0.1a 账号连接实验版（Windows CI 通过）

新增官方 SIWC DevKit 主进程适配、Windows DPAPI 加密、手动登录/续授权/选择/断开、按选定账号加载模型、固定测试消息的流式请求及取消、窄化 IPC、隐私告知和用量管理。并发切换锁定，切换后清空模型目录；测试请求不保存聊天记录，不自动调用，不访问网页历史。新增离线账号服务测试及 Windows 打包启动/DPAPI/IPC 冒烟测试。M0.1a 的真实 OAuth、流式响应仍需用户本人授权实测；独立 API Key 通道已进入 M0.1b。CI：[49253178947](https://github.com/luckierboria-coder/General-Projects/actions/runs/49253178947) 全部步骤成功，生成 Windows artifact 178,710,070 bytes。

显式 CommonJS sandbox preload、取消时序与账号标识修订见 e92a8096a2d791919d70c6bee388badd59797a7b。M0.1a 代码编译、离线测试、打包和无网络启动冒烟均通过；未完成真实 Plus 账号授权及模型调用验收。

## 2026-12-14 — M0.0 完成（Windows CI 验证）

- 建立 Windows 桌面工程：Electron 45.7.0、electron-vite 6.0.0、React 19.3.1、TypeScript 7.0.2、better-sqlite3 13.2.0。
- 固定 Node.js 24.23.0；生成并提交 package-lock.json；本地 setup 使用 SIWC 固定 commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a + npm ci。
- 建立 Windows GitHub Actions：依赖安装、类型检查、数据库测试、桌面构建、原生 SQLite 模块重建、Windows unpacked 打包。
- 最新完整成功记录：[CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916)，验证 commit 25181204c5b0e31d843db31bb947694b31fefc7a。所有步骤通过；Windows artifact 178,703,891 bytes。
- CI 期间修复了 default UUID 参数类型问题；数据库回归测试验证文件数据库关闭/重开后迁移保持幂等。
- npm 11 安装脚本策略已显式配置：只允许 better-sqlite3 13.2.0 的原生构建脚本；明确拒绝当前不需要的 electron-winstaller 5.4.0 安装脚本，并启用 strict-allow-scripts。
- SQLite schema v1：local_profiles、provider_accounts、conversations、messages、conversation_summaries、memory_items、memory_sources、settings、FTS5 messages_fts；消息序号使用 immediate transaction；账号表不保存 OAuth/API secret。
- 桌面壳、preload typed IPC 和初始 UI 已建立；启动时创建默认本地档案。
- 未完成：真实 SIWC OAuth、Windows safeStorage 凭证加密、模型列表、真实流式请求、完整聊天 UI、上下文压缩、长期记忆检索。尚未在用户机器实测或完成用户验收。
- 活动分支：feature/pic-m0-foundation。M0.0 的工程环境和代码构建验收通过，不代表聊天功能已经完成。

下一步：进入 M0.1，实现 Windows CredentialEncryption（Electron safeStorage/DPAPI）、SIWC 账号连接/断开和账号档案管理；先完成凭证不落业务数据库的自动化测试，再进行用户主动授权的真实账号测试。

---

# Progress — English

## 0.2.1 — Sign-in feedback and browser fallback

- The sign-in button explains missing consent and shows OpenAI discovery, browser launch and callback errors beside the control. After the official link is generated, the user can copy it into a browser on the same PC. The SIWC authorization and loopback callback are preserved. Cloud type checking and build passed, with 38 tests passed and one Windows-only test skipped. Live account authorization still requires the user.

## Web client scope update

- Development of the phase B Web client is deferred. It remains on ROADMAP.md with no restart date. The Windows desktop client remains the current focus. This is a documentation change.

## Current integration — Plus-only Local Agent

- Based on `cb293e5d4c601de9c9d97a84b92c3f94ec971377`, ported the execution foundation from [PR #1](https://github.com/luckierboria-coder/General-Projects/pull/1) into the current persistent chat, context and memory engines.
- PIC uses official SIWC for all model access. Removed independent API-key access and UI while preserving old chat text. The pinned DevKit lacks structured tool fields. Implemented text proposals, per-call approval, local result display and reviewed submission. Live-account acceptance is pending.
- Each device uses a non-roaming Windows directory. Upgrades copy prior chats and SIWC storage only after confirmation and retain originals. Legacy channel keys stay in the original directory. Cloud Linux type checking and the Electron build passed, with 35 tests passed and one Windows-only test skipped. The PowerShell regression timed out in [Windows CI 49456246394](https://github.com/luckierboria-coder/General-Projects/actions/runs/49456246394). After adjusting the Windows process environment and script argument handling, [PR #4](https://github.com/luckierboria-coder/General-Projects/pull/4) passed [Windows CI 49456609378](https://github.com/luckierboria-coder/General-Projects/actions/runs/49456609378) at `48bf37e8aa50191ea1e2ba7e3099512d49640856`, covering 36 tests, packaged offline proposal round-trip, install, reinstall and uninstall. Workspace-relative executables and their containment check were added afterward and passed Cloud Linux regression.


## 2026-12-15 — Cross-Agent persistence and Local Agent handoff status

- Current authoritative delivery branch: `feature/pic-chat-engine`, baseline head `3648f89bf7b34265a6814aca1a19b12a4d8cfe8b`. Every new Agent must preserve uncommitted Cloud Work changes before fetching remote refs; do not reset/clean over existing work.
- The Local Agent foundation was pushed to `agent/chatgpt/pic-local-agent-20261215`, commit `c5a5c1d01c3817b3bffd02140112ca841eeb0bc8`; source-branch Windows CI [49449693291](https://github.com/luckierboria-coder/General-Projects/actions/runs/49449693291) passed all steps.
- PR [#1](https://github.com/luckierboria-coder/General-Projects/pull/1) targets `feature/pic-chat-engine`; GitHub reports `mergeable=false / dirty`. It has not been merged. Do not claim Local Agent is already present on the delivery branch.
- Conflicts/overlaps cover AGENTS/README/ROADMAP/PROGRESS, package.json, main-process index.ts, preload, shared API and App.tsx. Cloud Work must port and reconcile each file on its own branch while preserving existing M0.2b–M3 functionality; do not blindly merge, force-push or reset.
- Added cross-Agent / Codex Cloud handoff rules: every project-state change must be committed to GitHub; each Agent uses an isolated branch and PR; Cloud Work tasks do not auto-sync commits pushed by other Agents; the user's existing Codex Cloud environment is shared across projects and no PIC-only environment should be created.
- The root management standard was merged into main through PR [#2](https://github.com/luckierboria-coder/General-Projects/pull/2), merge commit `955538ef872615f67c9f316f9f8437e99b8a6659`. This project's handoff/status documentation is proposed through PR [#3](https://github.com/luckierboria-coder/General-Projects/pull/3).
- The model-driven tool-call loop is not implemented. The latest entry supersedes the architecture plans in this historical handoff. The pinned SIWC DevKit does not expose tools, so keep automatic tool calling disabled for Plus.

## 2026-12-15 — M3 Windows installation and local recovery

- Bumped version to 0.2.0. Windows CI adds an NSIS installer with unpacked, install, reinstall, uninstall and user-data probe checks. Signing, cross-version upgrades on the user's machines and live-account acceptance remain pending.
- Chat history loads in pages. Context assembly reads a bounded recent window and compaction scans history incrementally. Device SQLite snapshots restore chats, summaries, memories and settings, preserve the pre-restore database and keep credential files separate.
- Cloud Linux type checking, 29 offline tests and the Electron build passed. The runtime dependency audit reported zero known vulnerabilities. Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751) passed all steps, including install, reinstall and uninstall validation.
- Phase B follows A's live-account and user acceptance. The multi-device design uses independent authorization for the same user with separate client histories.

## 2026-12-15 — M2 local long-term memory

- Schema v2 adds memory indexing and account constraints. Users can save memories from messages, enable local marker extraction, search by time and relevance, view sources, revise and delete entries. Prior versions are marked superseded and preserve provenance.
- Retrieval uses FTS5, lightweight bilingual concepts and lexical similarity. Marker extraction and sharing are off by default. Cross-chat retrieval is scoped by device, account and project. Semantic coverage is limited to the local implementation. No remote embeddings are used.
- Cloud Linux type checking and 28 offline tests passed, covering synonym retrieval, revisions, provenance, revocation of sharing and account isolation. [Windows CI 49446903823](https://github.com/luckierboria-coder/General-Projects/actions/runs/49446903823) passed; live-account acceptance remains pending.

## 2026-12-15 — M1 local context engine

- Added local BPE tokenization, model budgets, output reserves, complete recent turns, chat-scoped retrieval and versioned local extractive summaries. Summaries carry source sequence numbers and a digest of source data. Full chat text stays in the message table.
- Estimates reserve headroom for server framing. Unknown models receive a conservative budget. The OpenAI API channel sends an output cap. The current SIWC interface supports only local budgeting for output. Compaction makes no separate inference calls.
- Cloud Linux type checking and 26 offline tests passed. The long-chat regression covers 162 messages, repeated compaction, retrieval of an old message and chat isolation. [Windows CI 49446320738](https://github.com/luckierboria-coder/General-Projects/actions/runs/49446320738) passed; live long-chat acceptance remains pending.

## 2026-12-15 — M0.2c concurrency and chat data management

- Settings controls concurrent chat count. Each chat has its own cancellation signal, with up to three simultaneous generations per account.
- Added archive, trash, chat export, JSON history backups with transactional restore/import, and integrity checks for SQLite, foreign keys, message order and the index. Imports create detached archived copies. Backups exclude credentials and account bindings.
- Cloud Linux type checking and 24 offline tests passed. One test uses the same simulated account in two separate device databases and verifies that messages on one device stay absent from the other until an explicit archived-copy import. [Windows CI 49445846705](https://github.com/luckierboria-coder/General-Projects/actions/runs/49445846705) passed; live OAuth on two devices remains to be verified.

## 2026-12-15 — M0.2b persistent streamed chat

- Created `feature/pic-chat-engine` from the authoritative branch. Documentation reconciliation commit `44fb35312bca2c6214ae9e2cb659a02ff6f20af1` passed [Windows CI 49444634438](https://github.com/luckierboria-coder/General-Projects/actions/runs/49444634438).
- Each chat is bound to an account and the user picks a model from its catalog. Sending creates the user and pending reply records in one transaction and saves streamed output as it arrives. Supports independent cancellation, recovery of saved content, and retry of the last failed or stopped reply. Each OpenAI API chat send requires billing confirmation.
- ChatGPT Plus uses the selected authorization in the pinned SIWC release. Plan streams must finish before changing the selected authorization. The API channel uses the key profile bound to the chat.
- Type checking, 22 offline tests and the Electron build passed on Cloud Linux. [Windows CI 49445247266](https://github.com/luckierboria-coder/General-Projects/actions/runs/49445247266) passed on `b2729ac6a27638e0756fe0de69132bb5dcc9fd8e`, including the packaged Windows offline chat IPC and persistence smoke test. Live-account acceptance remains pending.
- Phase B multi-device acceptance requires the same user to complete official ChatGPT authorization independently on multiple devices they own. See the README for the procedure.

## 2026-12-15 — M0.2a persistent chat workspace

Baseline commit `91e0f205d915549b676290e1b698324b89a1b744` supports account binding, create/open/rename/archive and full-text history search. Startup marks leftover pending/streaming messages interrupted and retains saved content. The chat composer is still disabled.

[Windows CI 49261212047](https://github.com/luckierboria-coder/General-Projects/actions/runs/49261212047) passed type checking, offline regressions, Windows packaging and a no-network packaged runtime smoke test. Live-account and user-machine acceptance remain pending. M0.2b is next.

## 2026-12-14 — M0.1b API-key channel (Windows CI passed)

- Added OpenAI's official JavaScript SDK 7.74.0 as a direct dependency. The official Models API verifies API keys and discovers models; the Responses API provides SSE streaming diagnostics.
- Added a separate API Key Vault. Keys are encrypted with Windows safeStorage/DPAPI and written atomically to a separate file. SQLite stores only provider-account metadata and the final four characters. The renderer receives a key transiently in a password field, clears it immediately after IPC submission, and never uses localStorage or logs.
- Supports multiple API-key profiles, verification before saving, selection, deletion, model discovery, an explicitly initiated billable test request, cancellation and a billing/usage entry point.
- API-key usage belongs to the OpenAI API organization and is billed separately from ChatGPT Plus. Adding a key only requests the model catalog; it does not generate output.
- Added static vault-encryption tests, malformed-file/duplicate/invalid-key tests, no-persistence on failed authentication, SQLite metadata secret-exclusion, model-catalog isolation and streaming tests.
- CI [49258139953](https://github.com/luckierboria-coder/General-Projects/actions/runs/49258139953) passed all steps: dependency installation, type checking, 15 offline regression tests, Electron build, better-sqlite3 native rebuild, Windows packaging and packaged DPAPI/IPC/database startup smoke test. Windows artifact: 178,715,267 bytes; SHA-256 d8cfc4831213d7f7d352cdbd5ee9e28dc490934d3da56186aa831a80e1414a91.
- CI fixes included Node 24 strip-only parameter-property restrictions and .js/.ts source-module resolution differences in tests. Final CI passed on commit 2fc8981f53a552ecb6202b1243a65fa2a47425ec.
- Still pending: live API-key end-to-end validation; real SIWC Plus sign-in; full multi-chat UI, persistent messages, context compaction and memory retrieval.

## 2026-12-14 — M0.1a account connection lab (Windows CI passed)

Added the official SIWC DevKit main-process adapter, Windows DPAPI encryption, manual sign-in/reconsent/selection/disconnect, account-specific model discovery, a fixed-prompt streamed diagnostic and cancellation, narrow IPC, privacy notice and usage management. Account switching is locked during requests and invalidates the model catalog. Diagnostics are not saved as chat history; no automatic inference or web-history access. Added offline account-service tests and a packaged Windows startup/DPAPI/IPC smoke test. Live OAuth and streaming still require user-authorized testing; the separate API-key channel is now in M0.1b. CI [49253178947](https://github.com/luckierboria-coder/General-Projects/actions/runs/49253178947) passed all steps and produced a 178,710,070-byte Windows artifact.

The explicit CommonJS sandbox preload, cancellation timing and account identity fixes are recorded in e92a8096a2d791919d70c6bee388badd59797a7b. M0.1a passed compilation, offline tests, packaging and no-network startup smoke checks; live Plus authorization and inference remain unverified.

## 2026-12-14 — M0.0 complete (Windows CI verified)

- Established the Windows desktop toolchain: Electron 45.7.0, electron-vite 6.0.0, React 19.3.1, TypeScript 7.0.2 and better-sqlite3 13.2.0.
- Pinned Node.js 24.23.0; generated and committed package-lock.json; local setup uses SIWC pinned commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a plus npm ci.
- Added Windows GitHub Actions for dependency installation, type checking, database tests, desktop build, native SQLite rebuild and Windows unpacked packaging.
- Latest complete successful run: [CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916), validation commit 25181204c5b0e31d843db31bb947694b31fefc7a. All steps passed; Windows artifact size: 178,703,891 bytes.
- Fixed a TypeScript UUID-default parameter typing issue during CI; database regression tests now verify migration idempotence after closing and reopening a file-backed database.
- Explicit npm 11 install-script policy: allow only the better-sqlite3 13.2.0 native build script; explicitly deny the currently unnecessary electron-winstaller 5.4.0 install script; enable strict-allow-scripts.
- SQLite schema v1: local_profiles, provider_accounts, conversations, messages, conversation_summaries, memory_items, memory_sources, settings and FTS5 messages_fts. Message sequence allocation uses an immediate transaction; the account table stores no OAuth/API secrets.
- Added the desktop shell, typed preload IPC and initial UI; startup creates a default local profile.
- Not implemented: live SIWC OAuth, Windows safeStorage credential encryption, model listing, real streamed requests, full chat UI, context compaction or long-term memory retrieval. No user-machine runtime test or user acceptance yet.
- Active branch: feature/pic-m0-foundation. M0.0 environment and build acceptance passed; this does not mean chat features are complete.

Next: begin M0.1 with Windows CredentialEncryption (Electron safeStorage/DPAPI), SIWC account connect/disconnect and account profile management. First add automated tests proving credentials never enter the business database, then run a user-authorized live-account test.
